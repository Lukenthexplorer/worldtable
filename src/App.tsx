import { PaginaDoMundo } from "./pages/PaginaDoMundo";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { FundoMundo } from "./components/FundoMundo";
import { RotaProtegida } from "./components/RotaProtegida";
import { Biblioteca } from "./pages/Biblioteca";
import { Campanha } from "./pages/Campanha";
import { CriarCampanha } from "./pages/CriarCampanha";
import { CriarFicha } from "./pages/CriarFicha";
import { EditarPersonagem } from "./pages/EditarPersonagem";
import { Entrada } from "./pages/Entrada";
import { EntrarCampanha } from "./pages/EntrarCampanha";
import { Menu } from "./pages/Menu";

export default function App() {
  const { pathname } = useLocation();
  // Na mesa o mapa ocupa a tela: sem paisagens nem trilha do menu.
  const naMesa = /^\/campanhas\/[0-9a-f-]{36}$/.test(pathname);
  return (
    <>
      {/* Fica fora das rotas para a música não reiniciar ao trocar de tela. */}
      {!naMesa && <FundoMundo />}
      <Routes>
        <Route path="/" element={<Entrada />} />
        <Route element={<RotaProtegida />}>
          <Route path="/menu" element={<Menu />} />
          <Route path="/personagens" element={<Biblioteca />} />
          <Route path="/personagens/novo" element={<CriarFicha />} />
          <Route
            path="/personagens/:id/ficha"
            element={<CriarFicha key="ficha" />}
          />
          <Route path="/personagens/:id" element={<EditarPersonagem />} />
          <Route path="/campanhas/nova" element={<CriarCampanha />} />
          <Route path="/campanhas/entrar" element={<EntrarCampanha />} />
          <Route path="/campanhas/:id" element={<Campanha />} />
          <Route path="/mundo" element={<PaginaDoMundo />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
