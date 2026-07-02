import dotenv from 'dotenv';
dotenv.config();

export const config = {
  grpcPort: process.env.GRPC_PORT || '50056',
  nodeEnv:  process.env.NODE_ENV  || 'development',

  db: {
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME     || 'celo_platform',
    user:     process.env.DB_USER     || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
  },

  mono: {
    secretKey: process.env.MONO_SECRET_KEY || '',
    baseUrl:   'https://api.withmono.com',
  },

  paystack: {
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    baseUrl:   'https://api.paystack.co',
  },

  flutterwave: {
    secretKey: process.env.FLUTTERWAVE_SECRET_KEY || '',
    baseUrl:   'https://api.flutterwave.com/v3',
  },
};
