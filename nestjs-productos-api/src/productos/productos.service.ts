import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Producto } from './producto.entity';
import { CrearProductoDto } from './dto/crear-producto.dto';
import { ActualizarPrecioDto } from './dto/actualizar-precio.dto';

/** Forma del cuerpo de POST /productos ya validado por el JSON Schema. */
export interface DatosNuevoProducto {
  nombre: string;
  precio: number;
  categoria?: string;
}

@Injectable()
export class ProductosService {
  constructor(
    @InjectRepository(Producto)
    private readonly productosRepository: Repository<Producto>,
  ) {}

  findAll(nombre?: string): Promise<Producto[]> {
    if (!nombre) return this.productosRepository.find({ order: { id: 'ASC' } });
    return this.productosRepository.find({
      // P3-12: % y _ del cliente se buscan literalmente (en ILIKE la barra invertida es el escape por defecto).
      where: { nombre: ILike(`%${nombre.replace(/[\\%_]/g, '\\$&')}%`) },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Producto> {
    const producto = await this.productosRepository.findOneBy({ id });
    if (!producto) throw new NotFoundException(`Producto ${id} no existe`);
    return producto;
  }

  async crear(datos: DatosNuevoProducto): Promise<Producto> {
    // Solo se copian los campos del contrato (el JSON Schema ya rechazo los extra).
    const nuevo = this.productosRepository.create({
      nombre: datos.nombre,
      precio: datos.precio,
      categoria: datos.categoria,
    });
    const guardado = await this.productosRepository.save(nuevo);
    // P8-03 / P3-05: numeric(10,2) redondea; se devuelve lo que quedo persistido, no lo enviado.
    return this.findOne(guardado.id);
  }

  async reemplazar(id: number, dto: CrearProductoDto): Promise<void> {
    const producto = await this.findOne(id);
    producto.nombre = dto.nombre;
    producto.precio = dto.precio;
    // PUT reemplaza el recurso completo: sin categoria en el cuerpo, queda sin categoria (P8-02).
    producto.categoria = dto.categoria ?? null;
    await this.productosRepository.save(producto);
  }

  async actualizarPrecio(id: number, dto: ActualizarPrecioDto): Promise<Producto> {
    const producto = await this.findOne(id);
    producto.precio = dto.precio;
    await this.productosRepository.save(producto);
    return this.findOne(id);
  }

  async eliminar(id: number): Promise<void> {
    const resultado = await this.productosRepository.delete(id);
    if (resultado.affected === 0) {
      throw new NotFoundException(`Producto ${id} no existe`);
    }
  }
}