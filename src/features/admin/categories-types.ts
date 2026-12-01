// Tipos das categorias na administração (A05r).
export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  position: number;
  isVisible: boolean;
  productsCount: number;
  storesCount: number;
}
