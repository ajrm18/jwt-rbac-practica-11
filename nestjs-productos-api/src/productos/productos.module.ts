import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Producto } from './producto.entity';
import { ProductosController } from './productos.controller';
import { ProductosService } from './productos.service';

@Module({
  // PassportModule aporta AuthModuleOptions, que necesita JwtAuthGuard (@nestjs/passport 12).
  imports: [TypeOrmModule.forFeature([Producto]), PassportModule.register({ defaultStrategy: 'jwt' })],
  controllers: [ProductosController],
  providers: [ProductosService],
})
export class ProductosModule {}