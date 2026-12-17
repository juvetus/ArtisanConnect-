import 'reflect-metadata';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { TrainingService, youtubeVideoId } from './training.service.js';
import { TrainingController } from './training.controller.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

const id = 'dQw4w9WgXcQ';
const input = { title: 'Tutoriel', description: '', youtubeUrl: `https://youtu.be/${id}`, published: false };

describe('training videos', () => {
  it.each([
    `https://youtu.be/${id}`,
    `https://www.youtube.com/watch?v=${id}&t=20`,
    `https://m.youtube.com/shorts/${id}`,
    `https://youtube.com/embed/${id}`,
    `https://youtube.com/live/${id}`,
  ])('accepts a video URL: %s', (url) => {
    expect(youtubeVideoId(url)).toBe(id);
  });

  it.each([
    `http://youtube.com/watch?v=${id}`,
    `https://youtube.com.evil.example/watch?v=${id}`,
    `https://youtube.com@evil.example/watch?v=${id}`,
    `https://youtube.com:444/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&v=${id}`,
    'https://youtu.be/invalid',
    12,
  ])('rejects invalid URLs: %s', (url) => {
    expect(() => youtubeVideoId(url)).toThrow(BadRequestException);
  });

  it('filters public results and handles validation, duplicates and missing videos', async () => {
    const repository = {
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn((value) => value),
      save: vi.fn().mockRejectedValue({ code: '23505' }),
      findOneBy: vi.fn().mockResolvedValue(null),
      delete: vi.fn().mockResolvedValue({ affected: 0 }),
    };
    const service = new TrainingService(repository as never);
    await service.listPublished();
    expect(repository.find).toHaveBeenCalledWith(expect.objectContaining({ where: { published: true } }));
    await expect(service.create(input)).rejects.toThrow(ConflictException);
    await expect(service.create({ ...input, title: '  ' })).rejects.toThrow(BadRequestException);
    await expect(service.update('missing', input)).rejects.toThrow(NotFoundException);
    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
  });

  it('exposes only the published list publicly and restricts all administrative routes', async () => {
    const secret = 'training-test-secret';
    const jwt = new JwtService({ secret });
    const service = {
      listPublished: vi.fn().mockResolvedValue([{ title: 'Visible' }]),
      listAdmin: vi.fn().mockResolvedValue([{ title: 'Brouillon' }]),
      create: vi.fn().mockResolvedValue(input),
      update: vi.fn().mockResolvedValue(input),
      remove: vi.fn().mockResolvedValue({ deleted: true }),
    };
    const module = await Test.createTestingModule({
      controllers: [TrainingController],
      providers: [
        { provide: TrainingService, useValue: service },
        { provide: JwtService, useValue: jwt },
        Reflector,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    const app = module.createNestApplication();
    await app.init();
    const client = await jwt.signAsync({ sub: 'client', role: 'client' });
    const admin = await jwt.signAsync({ sub: 'admin', role: 'admin' });
    const uuid = '11111111-1111-4111-8111-111111111111';
    try {
      const publicResult = await request(app.getHttpServer()).get('/training-videos').expect(200);
      expect(publicResult.body).toEqual([{ title: 'Visible' }]);
      await request(app.getHttpServer()).get('/training-videos/admin').expect(401);
      await request(app.getHttpServer()).get('/training-videos/admin').auth(client, { type: 'bearer' }).expect(403);
      await request(app.getHttpServer()).post('/training-videos/admin').auth(client, { type: 'bearer' }).send(input).expect(403);
      await request(app.getHttpServer()).patch(`/training-videos/admin/${uuid}`).auth(client, { type: 'bearer' }).send(input).expect(403);
      await request(app.getHttpServer()).delete(`/training-videos/admin/${uuid}`).auth(client, { type: 'bearer' }).expect(403);
      await request(app.getHttpServer()).get('/training-videos/admin').auth(admin, { type: 'bearer' }).expect(200);
      await request(app.getHttpServer()).post('/training-videos/admin').auth(admin, { type: 'bearer' }).send(input).expect(201);
      await request(app.getHttpServer()).patch(`/training-videos/admin/${uuid}`).auth(admin, { type: 'bearer' }).send(input).expect(200);
      await request(app.getHttpServer()).delete(`/training-videos/admin/${uuid}`).auth(admin, { type: 'bearer' }).expect(200);
      await request(app.getHttpServer()).delete('/training-videos/admin/not-a-uuid').auth(admin, { type: 'bearer' }).expect(400);
    } finally {
      await app.close();
    }
  });
});
