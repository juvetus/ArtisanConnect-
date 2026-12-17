import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TrainingVideo } from '../../entities/training-video.entity.js';

export function youtubeVideoId(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2000) throw new BadRequestException('Lien YouTube invalide');
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new BadRequestException('Lien YouTube invalide'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new BadRequestException('Lien YouTube HTTPS requis');
  let id: string | null = null;
  if (url.hostname === 'youtu.be') {
    id = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    if (url.pathname === '/watch' && url.searchParams.getAll('v').length === 1) id = url.searchParams.get('v');
    else id = /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1] ?? null;
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new BadRequestException('Lien YouTube invalide');
  return id;
}

function videoDetails(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Objet JSON requis');
  const input = value as Record<string, unknown>;
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 200) throw new BadRequestException('Titre requis (200 caractères maximum)');
  if (typeof input.description !== 'string' || input.description.length > 2000) throw new BadRequestException('Description invalide (2000 caractères maximum)');
  if (typeof input.published !== 'boolean') throw new BadRequestException('Statut de publication requis');
  return { title: input.title.trim(), description: input.description.trim(), youtubeId: youtubeVideoId(input.youtubeUrl), published: input.published };
}

@Injectable()
export class TrainingService {
  constructor(@InjectRepository(TrainingVideo) private readonly videos: Repository<TrainingVideo>) {}

  listPublished() {
    return this.videos.find({ where: { published: true }, order: { createdAt: 'DESC', id: 'ASC' } });
  }

  listAdmin() {
    return this.videos.find({ order: { createdAt: 'DESC', id: 'ASC' } });
  }

  async create(input: unknown) {
    return this.save(this.videos.create(videoDetails(input)));
  }

  async update(id: string, input: unknown) {
    const details = videoDetails(input);
    const video = await this.videos.findOneBy({ id });
    if (!video) throw new NotFoundException('Vidéo introuvable');
    return this.save(Object.assign(video, details));
  }

  async remove(id: string) {
    const result = await this.videos.delete({ id });
    if (!result.affected) throw new NotFoundException('Vidéo introuvable');
    return { deleted: true };
  }

  private async save(video: TrainingVideo) {
    try { return await this.videos.save(video); }
    catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        throw new ConflictException('Cette vidéo YouTube existe déjà');
      }
      throw error;
    }
  }
}
