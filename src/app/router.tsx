import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { StoresAdminPage } from '@/features/admin/StoresAdminPage';
import { ModerationPage } from '@/features/admin/ModerationPage';
import { ReportsPage } from '@/features/admin/ReportsPage';
import { CategoriesPage } from '@/features/admin/CategoriesPage';
import { SupportPage } from '@/features/admin/SupportPage';
import { ReviewPage } from '@/features/reviews/ReviewPage';
import { StoreReviewsPage } from '@/features/reviews/StoreReviewsPage';
import { ApplicationsPage } from '@/features/admin/ApplicationsPage';
import { FeaturesPage } from '@/features/admin/FeaturesPage';
import { RequireAdmin } from '@/features/admin/RequireAdmin';
import { ConfirmEmailPage } from '@/features/auth/ConfirmEmailPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ProfilePage } from '@/features/auth/ProfilePage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignInPage } from '@/features/auth/SignInPage';
import { SignUpPage } from '@/features/auth/SignUpPage';
import { CartPage } from '@/features/cart/CartPage';
import { CheckoutDonePage } from '@/features/cart/CheckoutDonePage';
import { CheckoutPage } from '@/features/cart/CheckoutPage';
import { ExplorePage } from '@/features/catalog/ExplorePage';
import { HomePage } from '@/features/catalog/HomePage';
import { OrderPage } from '@/features/orders/OrderPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { OrdersPage } from '@/features/orders/OrdersPage';
import { ProductPage } from '@/features/catalog/ProductPage';
import { StorePage } from '@/features/catalog/StorePage';
import { StoresPage } from '@/features/catalog/StoresPage';
import { ProductFormPage } from '@/features/seller/ProductFormPage';
import { ProductsPage } from '@/features/seller/ProductsPage';
import { SellPage } from '@/features/seller/SellPage';
import { StoreDashboardPage } from '@/features/seller/StoreDashboardPage';
import { StoreEditPage } from '@/features/seller/StoreEditPage';
import { StoreRequestPage } from '@/features/seller/StoreRequestPage';
import { StoreRequestViewPage } from '@/features/seller/StoreRequestViewPage';
import { StoreOrderPage } from '@/features/seller/orders/StoreOrderPage';
import { StoreOrdersPage } from '@/features/seller/orders/StoreOrdersPage';
import { StoreStatusPage } from '@/features/seller/StoreStatusPage';
import { RequireAuth, RequireGuest } from './guards';
import { NotFoundPage } from './NotFoundPage';
import { routerFuture } from './router-future';

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/explorar', element: <ExplorePage /> },
  { path: '/lojas', element: <StoresPage /> },
  { path: '/produto/:id', element: <ProductPage /> },
  { path: '/loja/:slug', element: <StorePage /> },
  { path: '/loja/:slug/avaliacoes', element: <StoreReviewsPage /> },
  // Pedidos do comprador (C10–C13, K06): só com sessão.
  {
    path: '/pedidos',
    element: (
      <RequireAuth>
        <OrdersPage />
      </RequireAuth>
    ),
  },
  {
    path: '/pedidos/:codigo',
    element: (
      <RequireAuth>
        <OrderPage />
      </RequireAuth>
    ),
  },
  {
    path: '/pedidos/:codigo/avaliar',
    element: (
      <RequireAuth>
        <ReviewPage />
      </RequireAuth>
    ),
  },
  // Carrinho e checkout (C07–C09, S02): só com sessão; o visitante passa pelo C06.
  {
    path: '/carrinho',
    element: (
      <RequireAuth>
        <CartPage />
      </RequireAuth>
    ),
  },
  {
    path: '/checkout/entrega',
    element: (
      <RequireAuth>
        <CheckoutPage />
      </RequireAuth>
    ),
  },
  {
    path: '/pedidos/enviados/:grupo',
    element: (
      <RequireAuth>
        <CheckoutDonePage />
      </RequireAuth>
    ),
  },
  {
    path: '/entrar',
    element: (
      <RequireGuest>
        <SignInPage />
      </RequireGuest>
    ),
  },
  {
    path: '/esqueci',
    element: (
      <RequireGuest>
        <ForgotPasswordPage />
      </RequireGuest>
    ),
  },
  // Aberta: a ligação do email traz os tokens no fragmento e a página abre a sessão sozinha.
  { path: '/recuperar', element: <ResetPasswordPage /> },
  // Aberta: a ligação de confirmação do registo traz os tokens no fragmento (K02c se já não servir).
  { path: '/confirmar', element: <ConfirmEmailPage /> },
  {
    path: '/criar-conta',
    element: (
      <RequireGuest>
        <SignUpPage />
      </RequireGuest>
    ),
  },
  {
    path: '/perfil',
    element: (
      <RequireAuth>
        <ProfilePage />
      </RequireAuth>
    ),
  },
  // Candidatura da loja (V01–V03b), painel da loja aprovada (V04b, V02c) e produtos (V05–V06b).
  {
    path: '/vender',
    element: (
      <RequireAuth>
        <SellPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/pedido',
    element: (
      <RequireAuth>
        <StoreRequestPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/estado',
    element: (
      <RequireAuth>
        <StoreStatusPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/pedido/ver',
    element: (
      <RequireAuth>
        <StoreRequestViewPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/loja',
    element: (
      <RequireAuth>
        <StoreDashboardPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/loja/editar',
    element: (
      <RequireAuth>
        <StoreEditPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/produtos',
    element: (
      <RequireAuth>
        <ProductsPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/produtos/novo',
    element: (
      <RequireAuth>
        <ProductFormPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/produtos/:id',
    element: (
      <RequireAuth>
        <ProductFormPage />
      </RequireAuth>
    ),
  },
  // Notificações (K04): só com sessão; sem ela, o sino leva a entrar e volta aqui.
  {
    path: '/notificacoes',
    element: (
      <RequireAuth>
        <NotificationsPage />
      </RequireAuth>
    ),
  },
  // Pedidos do vendedor (V07–V09): só com sessão; a base só devolve os da loja de quem chama.
  {
    path: '/vender/pedidos',
    element: (
      <RequireAuth>
        <StoreOrdersPage />
      </RequireAuth>
    ),
  },
  {
    path: '/vender/pedidos/:codigo',
    element: (
      <RequireAuth>
        <StoreOrderPage />
      </RequireAuth>
    ),
  },
  { path: '/admin', element: <Navigate to="/admin/candidaturas" replace /> },
  {
    path: '/admin/candidaturas',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <ApplicationsPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/lojas',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <StoresAdminPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/categorias',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <CategoriesPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/suporte',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <SupportPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/produtos',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <ModerationPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/denuncias',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <ReportsPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  {
    path: '/admin/destaques',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <FeaturesPage />
        </RequireAdmin>
      </RequireAuth>
    ),
  },
  { path: '*', element: <NotFoundPage /> },
];

export function createAppRouter() {
  return createBrowserRouter(routes, { future: routerFuture });
}
