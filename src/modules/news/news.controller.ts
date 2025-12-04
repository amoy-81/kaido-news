import {
  Controller,
  Get,
  Query,
  Param,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { NewsService } from './news.service';
import { GetAllNewsDto } from './dto/get-all-news.dto';

@ApiTags('news')
@Controller('news')
export class NewsController {
  constructor(private readonly newsService: NewsService) {}

  // @Get('manual-add-news')
  // async manualAddNews(): Promise<string> {
  //   await this.newsService.addNews();
  //   return 'News added successfully';
  // }

  @Get()
  @ApiOperation({
    summary: 'Get all news',
    description:
      'Retrieve a paginated list of news items with optional filters',
  })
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
  @ApiOperation({
    summary: 'Get a single news item',
    description: 'Retrieve a specific news item by its ID',
  })
  getOneNews(@Param('newsId') newsId: string) {
    return this.newsService.getOneNews(newsId);
  }
}
