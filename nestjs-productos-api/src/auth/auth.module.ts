import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { leerConfigJwt } from './auth.config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    // Paso 2: el secreto se lee de ConfigService (sin valor por defecto) y se firma solo con HS256.
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const { secreto, emisor } = leerConfigJwt(config);
        return {
          secret: secreto,
          signOptions: { algorithm: 'HS256', expiresIn: '15m', issuer: emisor },
          verifyOptions: { algorithms: ['HS256'], issuer: emisor },
        };
      },
    }),
  ],
  controllers: [AuthController],
  // JwtAuthGuard y RolesGuard no se registran aqui: @UseGuards los crea en cada controlador.
  providers: [AuthService, JwtStrategy],
})
export class AuthModule {}
