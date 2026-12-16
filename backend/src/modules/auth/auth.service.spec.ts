import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

function createAuthService() {
  const usersService = {
    findByIdentifierWithPassword: vi.fn(),
    findByEmail: vi.fn(),
    findByPhone: vi.fn(),
    findById: vi.fn(),
    findActiveInstitutionByName: vi.fn(),
    findByPhoneVerification: vi.fn(),
    findByVerificationToken: vi.fn(),
    validatePassword: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    markEmailVerified: vi.fn(),
    setVerificationToken: vi.fn(),
    setPhoneVerification: vi.fn(),
    setPasswordResetToken: vi.fn(),
  };
  const jwtService = { sign: vi.fn(() => 'test-token') };
  const emailService = {
    sendVerificationEmail: vi.fn().mockResolvedValue(true),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(true),
  };
  const smsService = {};
  const artisanInvitations = {
    validateForRegistration: vi.fn(),
    markRegistered: vi.fn(),
    markAcceptedByUser: vi.fn(),
  };
  const configService = { get: vi.fn((_key: string, defaultValue?: string) => defaultValue) };
  const service = new AuthService(
    usersService as never,
    jwtService as never,
    emailService as never,
    smsService as never,
    configService as never,
    artisanInvitations as never,
  );

  return { service, usersService, jwtService, emailService, artisanInvitations };
}

describe('AuthService.register email validation', () => {
  it('creates company accounts without granting administrative roles', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockResolvedValue({ id: 'company-1', email: 'rep@example.com', name: 'Rep', role: 'company' });
    await expect(service.register({ email: 'rep@example.com' }, 'Password123!', 'Rep', 'company'))
      .resolves.toMatchObject({ role: 'company', verifiedEmail: false });
    expect(usersService.create).toHaveBeenCalledWith('rep@example.com', 'Password123!', 'Rep', 'company', undefined, expect.any(Object), undefined);
  });

  it.each(['admin', 'editor', 'viewer', 'unknown'])('rejects public registration as %s', async (role) => {
    const { service, usersService } = createAuthService();
    await expect(service.register({ email: 'rep@example.com' }, 'Password123!', 'Rep', role as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it.each(['not-an-email', 'user@localhost', 'first..last@example.com', 'user @example.com'])('rejects malformed email %s', async (email) => {
    const { service, usersService } = createAuthService();

    await expect(service.register({ email }, 'Password123!', 'Test User')).rejects.toBeInstanceOf(BadRequestException);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('rejects addresses longer than the email maximum', async () => {
    const { service, usersService } = createAuthService();
    const email = `${'a'.repeat(250)}@example.com`;

    await expect(service.register({ email }, 'Password123!', 'Test User')).rejects.toBeInstanceOf(BadRequestException);
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('creates an email account as unverified and reports whether the confirmation was sent', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockResolvedValue({ id: 'user-1', email: 'user@example.com', name: 'Test User', role: 'client' });

    const result = await service.register({ email: ' User@Example.com ' }, 'Password123!', 'Test User');

    expect(result.email).toBe('user@example.com');
    expect(result.verifiedEmail).toBe(false);
    expect(result.verificationEmailSent).toBe(true);
    expect(usersService.create).toHaveBeenCalledWith('user@example.com', 'Password123!', 'Test User', 'client', undefined, { city: undefined, district: undefined, neighborhood: undefined }, undefined);
  });

  it('creates an invited artisan account only for the invitation email', async () => {
    const { service, usersService, artisanInvitations } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    usersService.findActiveInstitutionByName.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Tekou Digital',
      role: 'institution',
      isActive: true,
    });
    usersService.create.mockResolvedValue({ id: 'artisan-1', email: 'awa@example.com', name: 'Awa', role: 'artisan' });
    artisanInvitations.validateForRegistration.mockResolvedValue('invitation-1');

    await expect(service.register({
      email: 'AWA@example.com',
      invitationToken: 'invitation-token',
    }, 'Password123!', 'Awa', 'artisan')).resolves.toMatchObject({
      role: 'artisan',
      verifiedEmail: false,
    });

    expect(artisanInvitations.validateForRegistration).toHaveBeenCalledWith('invitation-token', 'awa@example.com');
    expect(artisanInvitations.markRegistered).toHaveBeenCalledWith('invitation-1', 'artisan-1');
  });

  it('rejects invitation tokens for non-artisan or phone registrations', async () => {
    const { service, usersService, artisanInvitations } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    usersService.findByPhone.mockResolvedValue(null);

    await expect(service.register({
      email: 'user@example.com',
      invitationToken: 'invitation-token',
    }, 'Password123!', 'User', 'client')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.register({
      phone: '+237699000000',
      invitationToken: 'invitation-token',
    }, 'Password123!', 'User', 'artisan')).rejects.toBeInstanceOf(BadRequestException);

    expect(artisanInvitations.validateForRegistration).not.toHaveBeenCalled();
    expect(usersService.create).not.toHaveBeenCalled();
  });

  it('marks an invited artisan accepted after email verification', async () => {
    const { service, usersService, artisanInvitations } = createAuthService();
    usersService.findByVerificationToken.mockResolvedValue({
      id: 'artisan-1',
      email: 'awa@example.com',
      role: 'artisan',
      emailVerificationExpires: new Date(Date.now() + 60_000),
    });
    usersService.markEmailVerified.mockResolvedValue({
      id: 'artisan-1',
      email: 'awa@example.com',
      role: 'artisan',
    });

    await expect(service.verifyEmail('verification-token')).resolves.toMatchObject({ success: true });
    expect(artisanInvitations.markAcceptedByUser).toHaveBeenCalledWith('artisan-1');
  });

  it('sends a secure password reset link for an active user', async () => {
    const { service, usersService, emailService } = createAuthService();
    usersService.findById.mockResolvedValue({
      id: 'user-1',
      email: 'artisan@example.com',
      name: 'Awa',
      isActive: true,
    });

    await expect(service.sendPasswordResetForUser('user-1')).resolves.toMatchObject({
      success: true,
    });
    expect(usersService.setPasswordResetToken).toHaveBeenCalledWith(
      'user-1',
      expect.any(String),
      expect.any(Date),
    );
    expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'artisan@example.com',
      resetUrl: expect.stringContaining('/reset-password?token='),
    }));
  });

  it('passes declared artisan geography to account creation', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    const partnerId = '11111111-1111-4111-8111-111111111111';
    usersService.findById.mockResolvedValue({ id: partnerId, role: 'institution', isActive: true });
    usersService.create.mockResolvedValue({ id: 'artisan-1', email: 'user@example.com', name: 'Test', role: 'artisan' });
    await service.register({ email: 'user@example.com', partnerId, city: 'Yaoundé', district: 'Yaoundé VII', neighborhood: 'Autre quartier' }, 'Password123!', 'Test', 'artisan');
    expect(usersService.create).toHaveBeenCalledWith('user@example.com', 'Password123!', 'Test', 'artisan', undefined, { city: 'Yaoundé', district: 'Yaoundé VII', neighborhood: 'Autre quartier' }, partnerId);
  });

  it('uses Tekou Digital when an artisan does not select a partner', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);
    usersService.findActiveInstitutionByName.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Tekou Digital',
      role: 'institution',
      isActive: true,
    });
    usersService.create.mockResolvedValue({ id: 'artisan-1', email: 'artisan@example.com', name: 'Test', role: 'artisan' });

    await service.register({ email: 'artisan@example.com' }, 'Password123!', 'Test', 'artisan');
    expect(usersService.findActiveInstitutionByName).toHaveBeenCalledWith('Tekou Digital');
    expect(usersService.create).toHaveBeenCalledWith(
      'artisan@example.com',
      'Password123!',
      'Test',
      'artisan',
      undefined,
      { city: undefined, district: undefined, neighborhood: undefined },
      '11111111-1111-4111-8111-111111111111',
    );
  });

  it('validates a selected institutional partner and rejects public institution registration', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByEmail.mockResolvedValue(null);

    await expect(service.register({ email: 'partner@example.com' }, 'Password123!', 'Tekou Digital', 'institution'))
      .rejects.toThrow('réservée à l’administration');

    await expect(service.register({ email: 'artisan@example.com', partnerId: 'not-a-uuid' }, 'Password123!', 'Test', 'artisan'))
      .rejects.toThrow('Le partenaire sélectionné est invalide.');
    expect(usersService.findById).not.toHaveBeenCalled();

    usersService.findById.mockClear();
    const partnerId = '11111111-1111-4111-8111-111111111111';
    usersService.findById.mockResolvedValue({ id: partnerId, role: 'institution', isActive: false });
    await expect(service.register({ email: 'artisan@example.com', partnerId }, 'Password123!', 'Test', 'artisan'))
      .rejects.toThrow('Le partenaire sélectionné est introuvable ou n’est pas encore validé.');
    expect(usersService.create).not.toHaveBeenCalled();
  });
});

describe('AuthService.resendVerification', () => {
  it('reports provider failure instead of claiming the confirmation was sent', async () => {
    const { service, usersService, emailService } = createAuthService();
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', name: 'Test User', verifiedEmail: false,
    });
    emailService.sendVerificationEmail.mockResolvedValue(false);

    await expect(service.resendVerification({ email: 'user@example.com' }))
      .rejects.toThrow('L’envoi de l’e-mail est indisponible. Veuillez réessayer plus tard.');
  });

  it('reports success only after the email service accepts the confirmation', async () => {
    const { service, usersService, emailService } = createAuthService();
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', name: 'Test User', verifiedEmail: false,
    });

    await expect(service.resendVerification({ email: 'user@example.com' })).resolves.toEqual({
      success: true, message: 'Un nouvel email de confirmation vous a été envoyé.',
    });
    expect(emailService.sendVerificationEmail).toHaveBeenCalledOnce();
    expect(usersService.setVerificationToken).toHaveBeenCalledOnce();
  });
});

describe('AuthService.login verification gate', () => {
  it('requires email verification after the password has been validated', async () => {
    const { service, usersService, jwtService } = createAuthService();
    usersService.findByIdentifierWithPassword.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', isActive: true, verifiedEmail: false, verifiedPhone: false,
    });
    usersService.validatePassword.mockResolvedValue(true);

    await expect(service.login('user@example.com', 'Password123!')).rejects.toThrow('Veuillez vérifier votre adresse email');
    expect(usersService.validatePassword).toHaveBeenCalledOnce();
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('does not reveal verification status when the password is incorrect', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByIdentifierWithPassword.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', isActive: true, verifiedEmail: false,
    });
    usersService.validatePassword.mockResolvedValue(false);

    await expect(service.login('user@example.com', 'wrong-password')).rejects.toThrow(UnauthorizedException);
    await expect(service.login('user@example.com', 'wrong-password')).rejects.not.toThrow('Veuillez vérifier');
  });

  it('requires phone verification when signing in with a phone number', async () => {
    const { service, usersService, jwtService } = createAuthService();
    usersService.findByIdentifierWithPassword.mockResolvedValue({
      id: 'user-1', email: '237699000000@phone.artisanconnect.local', phone: '+237699000000', isActive: true, verifiedPhone: false,
    });
    usersService.validatePassword.mockResolvedValue(true);

    await expect(service.login('+237699000000', 'Password123!')).rejects.toThrow('Veuillez vérifier votre numéro de téléphone');
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('issues a session after the email has been verified', async () => {
    const { service, usersService, jwtService } = createAuthService();
    usersService.findByIdentifierWithPassword.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', name: 'Test User', role: 'client', isActive: true, verifiedEmail: true,
    });
    usersService.validatePassword.mockResolvedValue(true);

    const result = await service.login('USER@example.com', 'Password123!');

    expect(result.accessToken).toBe('test-token');
    expect(jwtService.sign).toHaveBeenCalledOnce();
  });

  it('issues a session after the phone has been verified', async () => {
    const { service, usersService, jwtService } = createAuthService();
    usersService.findByIdentifierWithPassword.mockResolvedValue({
      id: 'user-1', email: '237699000000@phone.artisanconnect.local', phone: '+237699000000', name: 'Test User', role: 'client', isActive: true, verifiedPhone: true,
    });
    usersService.validatePassword.mockResolvedValue(true);

    const result = await service.login('+237699000000', 'Password123!');

    expect(result.accessToken).toBe('test-token');
    expect(jwtService.sign).toHaveBeenCalledOnce();
  });
});

describe('AuthService.resendPhoneVerification', () => {
  it('returns a generic response for an unknown phone number', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByPhone.mockResolvedValue(null);

    const result = await service.resendPhoneVerification('+237699000000');

    expect(result.success).toBe(true);
    expect(result).not.toHaveProperty('developmentOtp');
  });

  it('does not issue another code while the current code is active', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByPhone.mockResolvedValue({ id: 'user-1', verifiedPhone: false });
    usersService.findByPhoneVerification.mockResolvedValue({ phoneVerificationExpires: new Date(Date.now() + 60_000) });

    const result = await service.resendPhoneVerification('+237699000000');

    expect(result.success).toBe(true);
    expect(usersService.setPhoneVerification).not.toHaveBeenCalled();
  });

  it('sends a new development code after the previous code expires', async () => {
    const { service, usersService } = createAuthService();
    usersService.findByPhone.mockResolvedValue({ id: 'user-1', verifiedPhone: false });
    usersService.findByPhoneVerification.mockResolvedValue({ phoneVerificationExpires: new Date(Date.now() - 1) });

    const result = await service.resendPhoneVerification('+237699000000');

    expect(result.success).toBe(true);
    expect(result.developmentOtp).toMatch(/^\d{6}$/);
    expect(usersService.setPhoneVerification).toHaveBeenCalledOnce();
  });
});