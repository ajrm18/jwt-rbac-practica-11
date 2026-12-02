import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { CATEGORIAS } from './categorias';

export class CrearProductoDto {
  @ApiProperty({ example: 'Audifonos', description: 'Nombre del producto', maxLength: 120 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  // P8-05 / P2-03: un nombre de solo espacios no es valido (igual que "pattern" del esquema v2).
  @Matches(/\S/, { message: 'nombre no puede ser solo espacios' })
  nombre: string;

  // P8-02: mismas reglas que el JSON Schema v2 ("minimum": 0), para que POST y PUT acepten lo mismo.
  @ApiProperty({ example: 25.0, description: 'Precio del producto en dolares', minimum: 0, maximum: 99999999.99 })
  @IsNumber()
  @Min(0)
  @Max(99999999.99)
  precio: number;

  // P8-02: el contrato v2 tambien se puede fijar al reemplazar (PUT); si se omite, queda sin categoria.
  @ApiPropertyOptional({ enum: CATEGORIAS, description: 'Categoria opcional (contrato v2)' })
  @IsOptional()
  @IsIn(CATEGORIAS)
  categoria?: string;
}
