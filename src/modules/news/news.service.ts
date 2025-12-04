import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RssService } from '../rss/rss.service';
import { News, NewsCategory } from 'src/entities';
import { NewsRss } from './constants/news.const';

@Injectable()
export class NewsService {
  private readonly logger = new Logger(NewsService.name);

  constructor(
    @InjectRepository(News)
    private readonly newsRepo: Repository<News>,
    @InjectRepository(NewsCategory)
    private readonly newsCategoryRepo: Repository<NewsCategory>,
    private readonly rssService: RssService,
  ) {}

  @Cron('0 8 * * *', {
    name: 'dailyIran9amJob',
    timeZone: 'Asia/Tehran',
  })
  runEveryMorningIranTime() {
    this.logger.log('👋 Running daily job at 08:00 Asia/Tehran');
    this.addNews();
  }

  async showRss() {
    const guilanNews = await this.rssService.fetchGilan({
      feeds: NewsRss,
      fetchContent: true, // ✅ گرفتن محتوای کامل برای نمایش
    });

    return guilanNews;
  }

  async getAllNews(filters?: {
    title?: string;
    content?: string;
    slug?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters?.page ?? 1;
    const limit = filters?.limit ?? 10;
    const skip = (page - 1) * limit;

    const queryBuilder = this.newsRepo
      .createQueryBuilder('news')
      .select([
        'news.id',
        'news.title',
        'news.description',
        'news.imagePath',
        'news.externalSourceName',
        'news.createdAt', // Needed for ordering
      ])
      .leftJoinAndSelect('news.categories', 'categories');

    // Add columns needed for filtering
    if (filters?.content) {
      queryBuilder.addSelect('news.content');
      queryBuilder.andWhere('news.content LIKE :content', {
        content: `%${filters.content}%`,
      });
    }

    if (filters?.title) {
      queryBuilder.andWhere('news.title LIKE :title', {
        title: `%${filters.title}%`,
      });
    }

    if (filters?.slug) {
      queryBuilder.addSelect('news.slug');
      queryBuilder.andWhere('news.slug LIKE :slug', {
        slug: `%${filters.slug}%`,
      });
    }

    queryBuilder.orderBy('news.createdAt', 'DESC');

    // Get total count before applying pagination
    const total = await queryBuilder.getCount();

    // Apply pagination
    queryBuilder.skip(skip).take(limit);

    const data = await queryBuilder.getMany();

    const totalPages = Math.ceil(total / limit);

    return {
      data: data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async getOneNews(newsId: string) {
    const news = await this.newsRepo.find({
      where: { id: newsId },
      relations: ['categories'],
    });

    if (!news[0]) {
      throw new NotFoundException('News not found');
    }

    return news[0];
  }

  async addNews() {
    this.logger.log('🔍 Fetching news from external RSS feeds');

    const guilanNews = await this.rssService.fetchGilan({
      feeds: NewsRss,
      fetchContent: true, // ✅ گرفتن محتوای کامل مقالات
    });

    this.logger.log('✅ Fetched ' + guilanNews.length + ' news items.');

    this.logger.log('🔍 Ensuring "خبرگذاری ها" category exists.');
    let externalNewsCategory = await this.newsCategoryRepo.findOne({
      where: { slug: 'خبرگذاری-ها' },
    });

    if (!externalNewsCategory) {
      this.logger.log('"خبرگذاری ها" category not found. Creating it.');

      externalNewsCategory = this.newsCategoryRepo.create({
        name: 'خبرگذاری ها',
        slug: 'خبرگذاری-ها',
      });

      await this.newsCategoryRepo.save(externalNewsCategory);

      this.logger.log('✅ Created "خبرگذاری ها" category.');
    }

    this.logger.log(
      '🔍 Saving fetched news items to the database (sequential)',
    );

    let savedItemCounter = 0;

    for (let i = 0; i < guilanNews.length; i++) {
      const item = guilanNews[i];
      this.logger.log(`${i} - Processing: ${item.title}`);

      const exists = await this.newsRepo.findOne({
        where: { title: item.title, externalLink: item.link },
      });
      if (exists) {
        this.logger.log(`↩️ Skipping existing: ${item.title}`);
        continue;
      }

      try {
        const newsEntity = this.newsRepo.create({
          title: item.title,
          externalLink: item.link,
          description: item.description,
          imagePath: item.image ?? '',
          slug: item.title,
          isExternal: true,
          externalSourceName: item.source.name,
          categories: [externalNewsCategory],
          content: item.content || item.description || '', // ✅ استفاده از محتوای کامل یا description
        });

        await this.newsRepo.save(newsEntity);
        savedItemCounter += 1;
        this.logger.log(`✅ ${i} Saved: ${item.title}`);
      } catch (err) {
        this.logger.error(`⛔ Error on ${i}: ${item.title}`);
        this.logger.error(err);
      }
    }

    this.logger.log(
      `🏁 Out of ${guilanNews.length} cases, ${savedItemCounter} were added to the news.`,
    );

    return guilanNews;
  }
}
