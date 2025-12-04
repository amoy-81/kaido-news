import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { NewsModule } from './modules/news/news.module';
import { RssModule } from './modules/rss/rss.module';
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseModule } from './infrastructure/database/database.module';

@Module({
  imports: [DatabaseModule, ScheduleModule.forRoot(), RssModule, NewsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
