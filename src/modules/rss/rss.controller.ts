import { Controller, Get, Query } from '@nestjs/common';
import { RssService } from './rss.service.js';

@Controller()
export class RssController {
  constructor(private readonly rss: RssService) {}
  @Get('gilan')
  async getGilan(@Query('q') q?: string, @Query('limit') limit?: string) {
    return this.rss.fetchGilan({
      q,
      limit: limit ? Number(limit) : undefined,
      feeds: [
        'https://www.irna.ir/rss/tp/14',
        'https://www.tasnimnews.com/fa/rss/feeds/3/0/0/0',
        'https://www.isna.ir/rss/tp/24',
        'https://www.khabarvarzeshi.com/rss',
        'https://www.hayat.ir/rss/tp/60',
        'https://www.varzesh3.com/rss/all',
        'https://kayhanvarzeshi.ir/fa/rss/allnews',
      ],
    });
  }
}
