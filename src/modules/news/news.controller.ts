import {
  Controller,
  Get,
  Query,
  Param,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { NewsService } from './news.service';
import { GetAllNewsDto } from './dto/get-all-news.dto';

@Controller('news')
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  // @Get('manual-add-news')
  // async manualAddNews(): Promise<string> {
  //   await this.newsService.addNews();
  //   return 'News added successfully';
  // }

  @Get()
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  getAllNews(@Query() query: GetAllNewsDto) {
    return this.newsService.getAllNews({
      title: query.title,
      content: query.content,
      slug: query.slug,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get(':newsId')
  getOneNews(@Param('newsId') newsId: string) {
    return this.newsService.getOneNews(newsId);
  }
}
