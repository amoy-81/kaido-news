import axios from 'axios';
import { Injectable, Logger } from '@nestjs/common';
import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';

const DEFAULT_FEEDS = process.env.FEED_URLS?.split(',')
  .map((s) => s.trim())
  .filter(Boolean) || [process.env.FEED_URL || 'https://www.irna.ir/rss/tp/14'];

const CACHE_TTL_MS = 0;

export interface FetchOptions {
  q?: string;
  limit?: number;
  feeds?: string[]; // آرایهٔ فیدها برای همین درخواست
  sort?: 'newest' | 'oldest'; // ترتیب نتایج
  fetchContent?: boolean; // ✅ آیا محتوای کامل مقالات را بگیریم؟
}

type SourceInfo = {
  name: string; // عنوان کانال/خبرگزاری (مثلاً "ایسنا - ورزشی")
  site: string; // origin سایت (مثلاً "https://www.isna.ir")
};

type NormalizedItem = {
  title: string;
  link: string;
  description: string;
  content?: string; // ✅ محتوای کامل مقاله
  image: string | null;
  categories: { text: string; domain: string }[];
  pubDate: string;
  pubTs?: number; // timestamp محاسبه‌شده برای سورت
  source: SourceInfo; // ✅ اضافه شد
};

@Injectable()
export class RssService {
  private parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    trimValues: true,
  });

  // کش درون‌حافظه‌ای ساده: per-URL
  private cache = new Map<
    string,
    { expiresAt: number; items: NormalizedItem[] }
  >();

  /**
   * خواندن تمام خبرها از چند فید
   */
  async fetchGilan(opts: FetchOptions = {}): Promise<NormalizedItem[]> {
    const feeds = (opts.feeds && opts.feeds.length ? opts.feeds : DEFAULT_FEEDS)
      .map((u) => u.trim())
      .filter(Boolean);

    const allItems = await this.getFeedItemsFromMany(feeds);

    // فیلتر q (اختیاری)
    let result = allItems;
    if (opts.q?.trim()) {
      const q = this.normalizeText(opts.q.trim());
      result = result.filter((it) =>
        this.normalizeText(`${it.title} ${it.description}`).includes(q),
      );
    }

    // حذف دابل‌ها (با اولویت link > title)
    result = this.dedupe(result);

    // سورت بر اساس pubDate
    result.forEach((it) => (it.pubTs = this.toTs(it.pubDate)));
    result.sort((a, b) =>
      (opts.sort ?? 'newest') === 'newest'
        ? b.pubTs! - a.pubTs!
        : a.pubTs! - b.pubTs!,
    );

    // limit (اختیاری)
    if (opts.limit && result.length > opts.limit) {
      result = result.slice(0, opts.limit);
    }

    // ✅ گرفتن محتوای کامل مقالات (اگر درخواست شده باشد)
    if (opts.fetchContent) {
      Logger.log(`Fetching content for ${result.length} articles...`);
      await this.fetchContentsForItems(result);
    }

    return result;
  }

  /**
   * خواندن و نرمالایز کردن آیتم‌های یک فید با کش + استخراج نام/سایت منبع
   */
  private async getFeedItems(url: string): Promise<NormalizedItem[]> {
    const now = Date.now();
    const cached = this.cache.get(url);
    if (cached && cached.expiresAt > now) {
      Logger.debug(`RSS cache hit: ${url}`);
      return cached.items;
    }

    Logger.log(`Fetching RSS: ${url}`);
    const { data } = await axios.get(url, {
      responseType: 'text',
      timeout: 15000,
      headers: {
        'User-Agent': 'Market-RSS/1.0 (+nestjs)',
        Accept:
          'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      maxRedirects: 3,
      validateStatus: (s) => s >= 200 && s < 400,
    });

    const json = this.parser.parse(data);
    const channel = json?.rss?.channel ?? json?.feed; // بعضی‌ها atom هستند

    // استخراج نام و سایت منبع
    const rawTitle = channel?.title?.['#text'] ?? channel?.title ?? '';
    const sourceName =
      (typeof rawTitle === 'string' ? rawTitle : '').trim() ||
      this.safeHostname(url);

    const rawLink = channel?.link?.href || channel?.link || url;
    const sourceSite = this.safeOrigin(rawLink) || this.safeOrigin(url);

    let items = channel?.item || channel?.entry || [];
    if (!Array.isArray(items)) items = [items].filter(Boolean);

    const normalized: NormalizedItem[] = items.map((raw: any) =>
      this.normalizeItem(raw, { name: sourceName, site: sourceSite }),
    );

    Logger.log(`Fetched ${normalized.length} items from ${url}`);

    this.cache.set(url, {
      expiresAt: now + CACHE_TTL_MS,
      items: normalized,
    });

    return normalized;
  }

  /**
   * گرفتن آیتم‌ها از چند فید به‌صورت موازی و تجمیع امن (با کنار گذاشتن خطایی‌ها)
   */
  private async getFeedItemsFromMany(
    urls: string[],
  ): Promise<NormalizedItem[]> {
    const settled = await Promise.allSettled(
      urls.map((u) => this.getFeedItems(u)),
    );
    const ok: NormalizedItem[] = [];
    settled.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        ok.push(...res.value);
      } else {
        Logger.error(
          `Failed to fetch RSS: ${urls[idx]} — ${res.reason?.message || res.reason}`,
        );
      }
    });
    return ok;
  }

  private normalizeItem(raw: any, source: SourceInfo): NormalizedItem {
    // RSS 2.0
    const categoriesRaw = raw.category || [];
    const categories = (
      Array.isArray(categoriesRaw) ? categoriesRaw : [categoriesRaw]
    )
      .filter(Boolean)
      .map((c: any) => {
        if (typeof c === 'string') return { text: c, domain: '' };
        return { text: c['#text'] || c.text || '', domain: c.domain || '' };
      });

    // Atom
    if (!categories.length && Array.isArray(raw.category)) {
      raw.category.forEach((c: any) => {
        categories.push({ text: c?.term || '', domain: c?.scheme || '' });
      });
    }

    let image: string | null = null;
    const enclosure = raw.enclosure;
    if (enclosure) {
      if (Array.isArray(enclosure)) {
        const pic =
          enclosure.find((e: any) => (e.type || '').startsWith('image/')) ||
          enclosure[0];
        image = pic?.url || null;
      } else {
        image = enclosure?.url || null;
      }
    } else if (raw['media:thumbnail']?.url) {
      image = raw['media:thumbnail']?.url;
    } else if (raw['media:content']?.url) {
      image = raw['media:content']?.url;
    }

    const title = raw.title?.['#text'] ?? raw.title ?? '';
    const link =
      raw.link?.href || raw.link || raw.guid?.['#text'] || raw.guid || '';
    const description =
      raw.description?.['#text'] ?? raw.description ?? raw.summary ?? '';

    const pubDate = raw.pubDate || raw.updated || raw.published || '';

    return {
      title,
      link,
      description,
      image,
      categories,
      pubDate,
      source, // ✅ منبع کنار هر آیتم
    };
  }

  // نرمال‌سازی متن فارسی/عربی برای match بهتر
  private normalizeText(s: string): string {
    if (!s) return '';
    return s
      .replace(/\u200c/g, ' ') // حذف نیم‌فاصله
      .replace(/ي/g, 'ی') // ی عربی → ی فارسی
      .replace(/ك/g, 'ک') // ک عربی → ک فارسی
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  // حذف دابل‌ها با اولویت لینک، بعد عنوان
  private dedupe(items: NormalizedItem[]): NormalizedItem[] {
    const byLink = new Map<string, NormalizedItem>();
    const byTitle = new Map<string, NormalizedItem>();

    for (const it of items) {
      const linkKey = it.link?.trim();
      const titleKey = this.normalizeText(it.title);
      if (linkKey) {
        if (!byLink.has(linkKey)) byLink.set(linkKey, it);
      } else {
        if (titleKey && !byTitle.has(titleKey)) byTitle.set(titleKey, it);
      }
    }
    return [...byLink.values(), ...byTitle.values()];
  }

  private toTs(pubDate: string): number {
    const ts = Date.parse(pubDate);
    return Number.isFinite(ts) ? ts : 0;
  }

  private safeHostname(u: string): string {
    try {
      return new URL(u).hostname.replace(/^www\./, '');
    } catch {
      return u;
    }
  }

  private safeOrigin(u: string): string {
    try {
      const url = new URL(u);
      return `${url.protocol}//${url.hostname}`;
    } catch {
      return '';
    }
  }

  /**
   * ✅ گرفتن محتوای کامل از لینک مقاله
   */
  private async fetchArticleContent(url: string): Promise<string> {
    try {
      Logger.debug(`Fetching content from: ${url}`);
      const { data } = await axios.get(url, {
        responseType: 'text',
        timeout: 15000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        },
        maxRedirects: 3,
        validateStatus: (s) => s >= 200 && s < 400,
      });

      const $ = cheerio.load(data);

      // حذف تگ‌های ناخواسته
      $(
        'script, style, nav, header, footer, aside, .ad, .advertisement, .social-share, .comments',
      ).remove();

      // تلاش برای پیدا کردن محتوای اصلی مقاله
      // اولویت: article, main, .content, .post-content, .article-content
      let content = '';

      const selectors = [
        'article',
        'main article',
        '.article-content',
        '.post-content',
        '.content',
        '.entry-content',
        '[role="article"]',
        '.news-content',
        '.story-body',
      ];

      for (const selector of selectors) {
        const element = $(selector).first();
        if (element.length > 0) {
          content = element.text().trim();
          if (content.length > 200) {
            // اگر محتوای کافی پیدا کردیم، استفاده می‌کنیم
            break;
          }
        }
      }

      // اگر محتوای کافی پیدا نکردیم، از body استفاده می‌کنیم
      if (!content || content.length < 200) {
        content = $('body').text().trim();
      }

      // پاکسازی: حذف فاصله‌های اضافی و خطوط خالی
      content = content
        .replace(/\s+/g, ' ')
        .replace(/\n\s*\n/g, '\n')
        .trim();

      // محدود کردن طول محتوا (اختیاری)
      const maxLength = 50000;
      if (content.length > maxLength) {
        content = content.substring(0, maxLength) + '...';
      }

      Logger.debug(`Extracted ${content.length} characters from ${url}`);
      return content;
    } catch (error) {
      Logger.warn(
        `Failed to fetch content from ${url}: ${error?.message || error}`,
      );
      return '';
    }
  }

  /**
   * ✅ گرفتن محتوای کامل برای چندین آیتم به صورت موازی (با محدودیت)
   */
  private async fetchContentsForItems(items: NormalizedItem[]): Promise<void> {
    // محدود کردن تعداد درخواست‌های همزمان برای جلوگیری از rate limiting
    const concurrency = 5;
    const batches: NormalizedItem[][] = [];

    for (let i = 0; i < items.length; i += concurrency) {
      batches.push(items.slice(i, i + concurrency));
    }

    for (const batch of batches) {
      await Promise.allSettled(
        batch.map(async (item) => {
          if (item.link) {
            item.content = await this.fetchArticleContent(item.link);
          }
        }),
      );
    }
  }
}
