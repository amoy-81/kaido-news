import { Module } from '@nestjs/common';
import { NewsService } from './news.service';
import { NewsController } from './news.controller';
import { RssModule } from '../rss/rss.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { News, NewsCategory } from 'src/entities';

@Module({
  imports: [TypeOrmModule.forFeature([News, NewsCategory]), RssModule],
  controllers: [NewsController],
  providers: [NewsService],
})
export class NewsModule {}
