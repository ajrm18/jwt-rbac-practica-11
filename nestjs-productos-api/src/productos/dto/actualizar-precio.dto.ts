import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

export class ActualizarPrecioDto {
  // P8-02: "minimum": 0, igual que el JSON Schema v2.
  @ApiProperty({ example: 60.0, description: 'Nuevo precio del producto en dolares', minimum: 0, maximum: 99999999.99 })
  @IsNumber()
  @Min(0)
  @Max(99999999.99)
  precio: number;
}
