import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import "./index.css";
import { Filas } from "./pages/Filas";
import { Mapa } from "./pages/Mapa";
import { Publicar } from "./pages/Publicar";

function NaoEncontrada() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
      <h1 className="text-3xl font-semibold">Página não encontrada</h1>
      <p className="mt-3 text-tinta-suave">
        Esse endereço não existe no Toca.{" "}
        <Link to="/" className="font-medium text-musgo underline underline-offset-4">
          Voltar para o mapa
        </Link>
        .
      </p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Mapa />} />
          <Route path="filas" element={<Filas />} />
          <Route path="publicar" element={<Publicar />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
