import { DataSourceOptions } from 'typeorm';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as dotenv from 'dotenv';
import { Entities } from '../constants/entities.const';

dotenv.config();

const type = 'postgres' as const;

export const commonTypeOrmConfig = {
  type,
  host: process.env.DB_HOST || '',
  port: parseInt(process.env.DB_PORT || ''),
  username: process.env.DB_USERNAME || '',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || '',
  entities: Entities,
  synchronize: false,
  ssl: {
    ca: process.env.DB_CA,
    rejectUnauthorized: true,
  },
};

export const getTypeOrmModuleOptions = (): TypeOrmModuleOptions => ({
  ...commonTypeOrmConfig,
});

export const dataSourceOptions: DataSourceOptions = {
  ...commonTypeOrmConfig,
};
