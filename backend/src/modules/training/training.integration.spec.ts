import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { TrainingVideo } from '../../entities/training-video.entity.js';
import { TrainingVideos1764400000000 } from '../../database/migrations/1764400000000-training-videos.js';
import { TrainingService } from './training.service.js';

describe.skipIf(process.env.TRAINING_INTEGRATION !== 'true')('training videos on isolated PostgreSQL', () => {
  const schema = `training_${randomUUID().replaceAll('-', '')}`;
  let db: DataSource;
  let created = false;

  beforeAll(async () => {
    const host = process.env.DB_HOST;
    if (host !== '127.0.0.1' || !process.env.DB_PORT || !process.env.DB_DATABASE || !process.env.DB_USERNAME || !process.env.DB_PASSWORD) {
      throw new Error('An explicitly configured local isolated PostgreSQL database is required');
    }
    db = new DataSource({
      type: 'postgres', host, port: Number(process.env.DB_PORT),
      username: process.env.DB_USERNAME, password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE, schema, entities: [TrainingVideo],
      synchronize: false, extra: { options: `-c search_path=${schema},public` },
    });
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    const runner = db.createQueryRunner();
    try { await new TrainingVideos1764400000000().up(runner); } finally { await runner.release(); }
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      try { if (created) await db.query(`DROP SCHEMA "${schema}" CASCADE`); }
      finally { await db.destroy(); }
    }
  });

  it('persists drafts, publishes, prevents duplicates and removes videos', async () => {
    const service = new TrainingService(db.getRepository(TrainingVideo));
    const input = { title: 'Tutoriel', description: 'Description', youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ', published: false };
    const draft = await service.create(input);
    expect(await service.listPublished()).toHaveLength(0);
    expect(await service.listAdmin()).toHaveLength(1);
    await expect(service.create(input)).rejects.toThrow('existe déjà');
    await service.update(draft.id, { ...input, published: true });
    expect((await service.listPublished()).map((video) => video.id)).toEqual([draft.id]);
    await service.update(draft.id, { ...input, published: false });
    expect(await service.listPublished()).toHaveLength(0);
    await service.remove(draft.id);
    expect(await service.listAdmin()).toHaveLength(0);
  });
});
