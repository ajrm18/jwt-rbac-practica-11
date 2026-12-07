import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { correlationIdDe } from '../common/correlation-id.middleware';
import { AuthService } from './auth.service';
import { LimiteLoginGuard } from './limite-login.guard';
import { LoginDto, TokenDto } from './login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  // P11-03: límite propio por IP; no basta el de Kong porque la API de Render es pública.
  @UseGuards(LimiteLoginGuard)
  @ApiOperation({ summary: 'Iniciar sesión y obtener un JWT (caduca a los 15 minutos)' })
  @ApiOkResponse({ type: TokenDto })
  @ApiUnauthorizedResponse({ description: 'Credenciales inválidas (mismo mensaje si el email no existe).' })
  @ApiBadRequestResponse({ description: 'Cuerpo inválido.' })
  @ApiTooManyRequestsResponse({ description: 'Más de LOGIN_LIMITE_POR_MINUTO intentos (10 por defecto) desde la misma IP en un minuto.' })
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<TokenDto> {
    return this.auth.login(dto.email, dto.password, correlationIdDe(req));
  }
}
