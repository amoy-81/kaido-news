import { Controller, Get } from '@nestjs/common';
import { NewsService } from './news.service';

@Controller('news')
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  @Get('manual-add-news')
  async manualAddNews(): Promise<string> {
    await this.newsService.addNews();
    return 'News added successfully';
  }

  @Get('show')
  async getNews(): Promise<string> {
    await this.newsService.addNews();
    return 'News added successfully';
  }
}
