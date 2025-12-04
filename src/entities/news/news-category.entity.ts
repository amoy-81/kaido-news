import { Entity, Column, ManyToMany } from "typeorm";
import { News } from "./news.entity";
import { BaseEntityWithId } from "src/common/entities";

@Entity("newsCategories")
export class NewsCategory extends BaseEntityWithId {
  @Column({ unique: true })
  name: string;

  @Column({ unique: true })
  slug: string;

  @ManyToMany(() => News, (news) => news.categories)
  news: News[];
}
