import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminAdvisorController } from './admin-advisor.controller.js';
import { AdminAdvisorService, advisorTopic } from './admin-advisor.service.js';
import { ProspectingGmailService } from './prospecting-gmail.service.js';

const response = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });
const scope = 'https://www.googleapis.com/auth/gmail.readonly';
const gmailConfig = () => new ConfigService({
  PROSPECTING_GMAIL_ENABLED: 'true', PROSPECTING_GMAIL_CLIENT_ID: 'client-test',
  PROSPECTING_GMAIL_CLIENT_SECRET: 'secret-test', PROSPECTING_GMAIL_REFRESH_TOKEN: 'refresh-test', PROSPECTING_GMAIL_MAILBOX: 'prospection@example.test',
});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('admin advisor', () => {
  it('recognizes supported questions and refuses negation or unsupported requests', () => {
    expect(advisorTopic('Quels prospects intéressés attendent un suivi ?')).toBe('followups');
    expect(advisorTopic('Which opportunities match our profiles?')).toBe('matches');
    expect(advisorTopic('Quels e-mails sont à examiner ?')).toBe('email');
    expect(() => advisorTopic('Ne pas contacter les artisans prioritaires')).toThrow(BadRequestException);
    expect(() => advisorTopic('Envoie un message à tout le monde')).toThrow(BadRequestException);
  });

  it('provides cited matches without claiming unverified source records are applicants', async () => {
    const artisan = { find: vi.fn().mockResolvedValue([{ id: 'a', name: 'Artisan A', trade: 'menuiserie', region: 'Douala' }]) };
    const source = { find: vi.fn().mockResolvedValue([{ id: 's', name: 'Source B', activity: 'menuiserie', source: 'sigemib' }]) };
    const interests = { find: vi.fn() };
    const companies = { find: vi.fn().mockResolvedValue([{ id: 'c', name: 'Entreprise C', trades: ['menuiserie'], location: 'Douala' }]) };
    const notices = { find: vi.fn().mockResolvedValue([{ id: 'o', title: 'Mobilier', trades: ['menuiserie'], location: 'Douala', deadline: new Date('2030-01-01T00:00:00Z') }]) };
    const agent = new AdminAdvisorService(artisan as never, source as never, interests as never, companies as never, notices as never, {} as never, {} as never, new ConfigService());
    const result = await agent.answer('Quelles opportunités correspondent aux profils ?');
    expect(result.items.map((item) => item.id)).toEqual(['company:c:o', 'artisan:a:o', 'source:s:o']);
    expect(result.items[2].evidence.join(' ')).toContain('non vérifiée');
    expect(result.items[2].action).toContain('pas une candidature');
    expect(companies.find).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'verified' } }));
    expect(notices.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'published' }) }));
  });

  it('limits pending interested follow-ups to messages not already replied to', async () => {
    const messages = { find: vi.fn().mockResolvedValueOnce([{ id: 'm', senderId: '237600000000', text: 'oui', messageType: 'text', classification: 'interested', receivedAt: new Date('2026-01-01T00:00:00Z'), sourceLeadId: null, replyStatus: 'none' }]).mockResolvedValueOnce([]) };
    const agent = new AdminAdvisorService({} as never, {} as never, {} as never, {} as never, {} as never, messages as never, {} as never, new ConfigService());
    const result = await agent.answer('Quels prospects intéressés attendent un suivi ?');
    expect(messages.find).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'pending', classification: 'interested', replyStatus: 'none' } }));
    expect(result.items[0].evidence.join(' ')).toContain('Identité non associée');
    expect(result.limitations.join(' ')).toContain('désactivée');
  });

  it('does not propose follow-up when the sender has a recognized refusal', async () => {
    const messages = { find: vi.fn().mockResolvedValueOnce([{ id: 'm', senderId: '237600000000', text: 'oui', messageType: 'text', classification: 'interested', receivedAt: new Date(), sourceLeadId: null, replyStatus: 'none' }]).mockResolvedValueOnce([{ senderId: '237600000000' }]) };
    const agent = new AdminAdvisorService({} as never, {} as never, {} as never, {} as never, {} as never, messages as never, {} as never, new ConfigService());
    const result = await agent.answer('Quels prospects intéressés attendent un suivi ?');
    expect(result.items).toEqual([]);
  });

  it('requires an authenticated administrator on the HTTP route', async () => {
    const advisor = { answer: vi.fn().mockResolvedValue({ items: [], limitations: [] }) };
    const module = await Test.createTestingModule({ controllers: [AdminAdvisorController], providers: [{ provide: AdminAdvisorService, useValue: advisor }] }).compile();
    const app = module.createNestApplication();
    const jwt = new JwtService({ secret: 'integration-test-secret' });
    app.useGlobalGuards(new JwtAuthGuard(jwt, app.get(Reflector)));
    await app.init();
    try {
      const path = '/agents/admin-advisor';
      await request(app.getHttpServer()).post(path).send({ question: 'test' }).expect(401);
      await request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${jwt.sign({ sub: '1', role: 'artisan' })}`).send({ question: 'test' }).expect(403);
      const allowed = await request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${jwt.sign({ sub: '2', role: 'admin' })}`).send({ question: 'test' }).expect(201);
      expect(allowed.headers['cache-control']).toBe('no-store');
      expect(advisor.answer).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });
});

describe('read-only Gmail prospecting label', () => {
  it('never accesses Gmail when disabled or when OAuth scope is too broad', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ access_token: 'test', scope: 'https://mail.google.com/' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProspectingGmailService(new ConfigService()).list()).rejects.toThrow('désactivée');
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(new ProspectingGmailService(gmailConfig()).list()).rejects.toThrow('lecture seule');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requests only the dedicated label and rejects messages missing that label', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ access_token: 'test', scope }))
      .mockResolvedValueOnce(response({ emailAddress: 'prospection@example.test' }))
      .mockResolvedValueOnce(response({ labels: [{ id: 'Label_1', name: 'ArtisanConnect/Prospection' }, { id: 'Label_2', name: 'Personnel' }] }))
      .mockResolvedValueOnce(response({ messages: [{ id: 'abc123' }] }))
      .mockResolvedValueOnce(response({ labelIds: ['Label_2'], payload: { headers: [] }, snippet: 'texte privé' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProspectingGmailService(gmailConfig()).list()).rejects.toThrow('ne porte plus le libellé');
    const listUrl = new URL(String(fetchMock.mock.calls[3][0]));
    expect(listUrl.searchParams.get('labelIds')).toBe('Label_1');
    expect(listUrl.searchParams.get('q')).toContain('-in:sent');
  });

  it('shows only labelled received metadata and marks additional pages', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ access_token: 'test', scope }))
      .mockResolvedValueOnce(response({ emailAddress: 'prospection@example.test' }))
      .mockResolvedValueOnce(response({ labels: [{ id: 'Label_1', name: 'ArtisanConnect/Prospection' }] }))
      .mockResolvedValueOnce(response({ messages: [{ id: 'abc123' }, { id: 'sent456' }], nextPageToken: 'next' }))
      .mockResolvedValueOnce(response({ labelIds: ['Label_1', 'INBOX'], payload: { headers: [{ name: 'Subject', value: 'Bonjour' }, { name: 'From', value: 'Artisan' }] }, snippet: 'Oui' }))
      .mockResolvedValueOnce(response({ labelIds: ['Label_1', 'SENT'], payload: { headers: [] }, snippet: 'Sent' }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await new ProspectingGmailService(gmailConfig()).list();
    expect(result).toEqual({ items: [{ id: 'abc123', subject: 'Bonjour', from: 'Artisan', date: '', snippet: 'Oui' }], truncated: true });
    expect(String(fetchMock.mock.calls[4][0])).toContain('format=metadata');
  });

  it('refuses to read messages from an unexpected mailbox', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ access_token: 'test', scope }))
      .mockResolvedValueOnce(response({ emailAddress: 'other@example.test' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProspectingGmailService(gmailConfig()).list()).rejects.toThrow('ne correspond pas');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
