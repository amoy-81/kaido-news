import { Module } from '@nestjs/common';
import { NewsService } from './news.service';
import { NewsController } from './news.controller';
import { RssModule } from '../rss/rss.module';
import { News } from 'src/entities/entities/News';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NewsCategories } from 'src/entities/entities/NewsCategories';

@Module({
  imports: [TypeOrmModule.forFeature([News, NewsCategories]), RssModule],
  controllers: [NewsController],
  providers: [NewsService],
})
export class NewsModule {}
