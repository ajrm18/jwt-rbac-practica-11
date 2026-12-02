import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProductoDto {
  @ApiProperty({ example: 1, description: 'Identificador unico del producto' })
  id: number;

  @ApiProperty({ example: 'Teclado mecanico', description: 'Nombre del producto' })
  nombre: string;

  @ApiProperty({ example: 45.9, description: 'Precio del producto en dolares' })
  precio: number;

  @ApiPropertyOptional({
    example: 'electronica',
    nullable: true,
    enum: ['electronica', 'oficina', 'hogar'],
    description: 'Categoria (contrato v2); null si no se indico',
  })
  categoria?: string | null;
}

class EnlaceDto {
  @ApiProperty({ example: '/api/v1/productos/1' })
  href: string;

  @ApiProperty({ example: 'GET' })
  method: string;
}

class EnlacesProductoDto {
  @ApiProperty({ type: EnlaceDto }) self: EnlaceDto;
  @ApiProperty({ type: EnlaceDto }) actualizar: EnlaceDto;
  @ApiProperty({ type: EnlaceDto }) actualizarPrecio: EnlaceDto;
  @ApiProperty({ type: EnlaceDto }) eliminar: EnlaceDto;
}

/** Respuesta de GET /productos/{id}: el producto con sus enlaces HATEOAS (P2-04). */
export class ProductoConEnlacesDto extends ProductoDto {
  @ApiProperty({ type: EnlacesProductoDto })
  _links: EnlacesProductoDto;
}
