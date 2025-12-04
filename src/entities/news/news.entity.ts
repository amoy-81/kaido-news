import { Column, Entity, JoinTable, ManyToMany } from 'typeorm';
import { NewsCategory } from './news-category.entity';
import { BaseEntityWithId } from 'src/common/entities';

@Entity()
export class News extends BaseEntityWithId {
  @Column()
  title: string;

  @Column()
  description: string;

  @Column()
  content: string;

  @Column({ unique: true })
  slug: string;

  @Column({ nullable: true, default: null })
  imagePath: string;

  @Column({ default: false })
  isExternal: boolean;

  @Column({ nullable: true, default: null })
  externalLink: string;

  @Column({ nullable: true, default: null })
  externalSourceName: string;

  @ManyToMany(() => NewsCategory, (category) => category.news)
  @JoinTable({ name: 'news_categories' })
  categories: NewsCategory[];
}
