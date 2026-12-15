import { defineRailway, github, postgres, project, service } from "railway/iac";

const region = "europe-west4-drams3a";
const repository = "juvetus/ArtisanConnect-";
const branch = "staging";

export default defineRailway((ctx) => {
  const database = postgres("artisanconnect-db-staging", { region });

  const api = service("artisanconnect-api-staging", {
    source: github(repository, { branch, rootDirectory: "backend" }),
    build: "npm ci --include=dev && npm run build",
    start: "npm run start:prod",
    healthcheck: "/",
    healthcheckTimeout: 300,
    replicas: { [region]: 1 },
    env: {
      NODE_ENV: "production",
      DEMO_MODE: "false",
      JWT_SECRET: ctx.shared.JWT_SECRET,
      JWT_EXPIRATION: "7d",
      ORANGE_MONEY_MODE: "mock",
      ADMIN_EMAIL: ctx.shared.ADMIN_EMAIL,
      ADMIN_PASSWORD: ctx.shared.ADMIN_PASSWORD,
      ADMIN_NAME: "Administration ArtisanConnect Staging",
      DB_HOST: database.env.PGHOST,
      DB_PORT: database.env.PGPORT,
      DB_USERNAME: database.env.PGUSER,
      DB_PASSWORD: database.env.PGPASSWORD,
      DB_DATABASE: database.env.PGDATABASE,
      DB_SYNCHRONIZE: ctx.shared.ARTISANCONNECT_DB_SYNCHRONIZE,
      DB_RETRY_ATTEMPTS: "5",
      DB_RETRY_DELAY: "3000",
      FRONTEND_URL: ctx.shared.ARTISANCONNECT_FRONTEND_URL,
      API_URL: ctx.shared.ARTISANCONNECT_API_URL,
      MOMO_MODE: "sandbox",
      MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
      MOMO_TARGET_ENVIRONMENT: "sandbox",
      MOMO_API_USER: ctx.shared.MOMO_API_USER,
      MOMO_API_KEY: ctx.shared.MOMO_API_KEY,
      MOMO_SUBSCRIPTION_KEY: ctx.shared.MOMO_SUBSCRIPTION_KEY,
      MOMO_WEBHOOK_SECRET: ctx.shared.MOMO_WEBHOOK_SECRET,
      NOTCHPAY_MODE: "test",
      NOTCHPAY_PUBLIC_KEY: ctx.shared.NOTCHPAY_TEST_PUBLIC_KEY,
      NOTCHPAY_WEBHOOK_HASH: ctx.shared.NOTCHPAY_TEST_WEBHOOK_HASH,
      STRIPE_MODE: "test",
      STRIPE_SECRET_KEY: ctx.shared.STRIPE_TEST_SECRET_KEY,
      STRIPE_WEBHOOK_SECRET: ctx.shared.STRIPE_TEST_WEBHOOK_SECRET,
      OPPORTUNITY_WATCH_ENABLED: "true",
      OPPORTUNITY_WHATSAPP_ENABLED: "false",
      WHATSAPP_ACCESS_TOKEN: ctx.shared.WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_PHONE_NUMBER_ID: ctx.shared.WHATSAPP_PHONE_NUMBER_ID,
      WHATSAPP_APP_SECRET: ctx.shared.WHATSAPP_APP_SECRET,
      WHATSAPP_NOTIFICATION_TEMPLATE: ctx.shared.WHATSAPP_NOTIFICATION_TEMPLATE,
      WHATSAPP_TEMPLATE_LANGUAGE: "fr",
      WHATSAPP_GRAPH_API_VERSION: "v22.0",
      SMTP_ENABLED: "true",
      SMTP_HOST: "smtp-relay.brevo.com",
      SMTP_PORT: "587",
      SMTP_SECURE: "false",
      SMTP_USER: ctx.shared.SMTP_USER,
      SMTP_PASSWORD: ctx.shared.SMTP_PASSWORD,
      SMTP_FROM: "ArtisanConnect <admin@artisanconnectcm.info>",
      PHONE_OTP_MODE: "brevo",
      BREVO_API_KEY: ctx.shared.BREVO_API_KEY,
      BREVO_SMS_SENDER: ctx.shared.BREVO_SMS_SENDER,
      AI_API_KEY: ctx.shared.AI_API_KEY,
      AI_BASE_URL: "https://api.openai.com/v1",
      AI_MODEL: "gpt-4o-mini",
      AI_IMAGE_MODEL: "gpt-image-1",
      CLOUDINARY_CLOUD_NAME: ctx.shared.CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: ctx.shared.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: ctx.shared.CLOUDINARY_API_SECRET,
    },
  });

  const web = service("artisanconnect-web-staging", {
    source: github(repository, { branch, rootDirectory: "frontend" }),
    build: "npm ci --include=dev && npm run build",
    start: "npm run start",
    healthcheck: "/",
    healthcheckTimeout: 300,
    replicas: { [region]: 1 },
    env: {
      NEXT_PUBLIC_API_URL: ctx.shared.ARTISANCONNECT_API_URL,
      NEXT_PUBLIC_SITE_URL: ctx.shared.ARTISANCONNECT_FRONTEND_URL,
      NEXT_PUBLIC_WHATSAPP_NUMBER: "237651064803",
      NEXT_PUBLIC_PHONE_AUTH_ENABLED: "true",
      NEXT_PUBLIC_DEMO_MODE: "false",
      NEXT_PUBLIC_MOBILE_MONEY_MODE: "test",
      NEXT_PUBLIC_MOBILE_MONEY_ENABLED: "true",
      NEXT_PUBLIC_CARRIER_MODE: "simulation",
    },
  });

  return project("artisanconnect-railway-pilot", {
    resources: [database, api, web],
  });
});
