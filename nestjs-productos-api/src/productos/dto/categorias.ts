import esquema from '../schemas/producto.schema.v2.json';

/** Valores permitidos de `categoria`, leidos del contrato v2 (una sola fuente de verdad). */
export const CATEGORIAS: string[] = esquema.properties.categoria.enum;
