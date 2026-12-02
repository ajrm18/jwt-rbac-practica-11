import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@curso.edu' })
  @IsEmail({}, { message: 'email debe ser un correo válido' })
  @MaxLength(254)
  email!: string;

  // bcrypt solo usa los primeros 72 bytes; el límite evita además peticiones enormes.
  @ApiProperty({ example: '(se entrega aparte)', minLength: 1, maxLength: 72 })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class TokenDto {
  @ApiProperty({ description: 'JWT HS256 con { sub, rol, iss, iat, exp }; caduca a los 15 minutos.' })
  access_token!: string;
}
