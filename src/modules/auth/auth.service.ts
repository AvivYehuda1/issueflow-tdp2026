import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { InvalidatedToken } from '../../entities';
import { LoginDto } from './dto';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private configService: ConfigService,
    @InjectRepository(InvalidatedToken)
    private invalidatedTokenRepository: Repository<InvalidatedToken>,
  ) {}

  async validateUser(username: string, password: string): Promise<any> {
    const user = await this.usersService.findByUsernameWithPassword(username);
    
    if (!user) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    
    if (!isPasswordValid) {
      return null;
    }

    const { password: _, ...result } = user;
    return result;
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.username, loginDto.password);
    
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };

    const expiresIn = this.configService.get<number>('JWT_EXPIRES_IN', 3600);

    return {
      accessToken: this.jwtService.sign(payload),
      tokenType: 'Bearer',
      expiresIn,
    };
  }

  async logout(token: string): Promise<void> {
    const decoded = this.jwtService.decode(token) as any;
    
    if (!decoded || !decoded.exp) {
      return;
    }

    const expiresAt = new Date(decoded.exp * 1000);

    await this.invalidatedTokenRepository.save({
      token,
      expiresAt,
    });
  }

  async cleanupExpiredTokens(): Promise<void> {
    await this.invalidatedTokenRepository.delete({
      expiresAt: LessThan(new Date()),
    });
  }

  extractTokenFromHeader(authHeader: string): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7);
  }
}
