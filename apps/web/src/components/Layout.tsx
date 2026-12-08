import { ArrowUp, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useOutletContext } from "react-router";
import { api, type ErroApi, type VisaoGeral } from "../lib/api";
import { usePeriodico } from "../lib/usePeriodico";

const LINKS = [
  { para: "/", rotulo: "Mapa", fim: true },
  { para: "/filas", rotulo: "Filas", fim: false },
  { para: "/publicar", rotulo: "Publicar mensagem", fim: false },
];

const REPOSITORIO = "https://github.com/marcusguarani/toca-rabbitmq";

export interface ContextoToca {
  vhost: string;
  setVhost: (v: string) => void;
  visao: VisaoGeral | null;
  erroConexao: ErroApi | null;
}

export const useToca = () => useOutletContext<ContextoToca>();

export function Marca({ clara = false }: { clara?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill={clara ? "#F2C46D" : "#0F4C4A"} />
        <path
          d="M7 24V17a9 9 0 0 1 18 0v7"
          fill="none"
          stroke={clara ? "#0F4C4A" : "#F2C46D"}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="16" cy="20" r="2.6" fill={clara ? "#0F4C4A" : "#F2C46D"} />
      </svg>
      <span className={`text-xl font-semibold tracking-tight ${clara ? "text-white" : "text-musgo"}`}>Toca</span>
    </span>
  );
}

export function IconeGithub({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

function StatusConexao({ visao, erro }: { visao: VisaoGeral | null; erro: ErroApi | null }) {
  let cor = "bg-[#9aa5b1]";
  let texto = "Conectando…";
  let detalhe = "";
  if (erro) {
    cor = "bg-alerta";
    texto = erro.codigo === "api_fora" ? "API fora do ar" : "Sem conexão com o RabbitMQ";
    detalhe = erro.message;
  } else if (visao?.modo === "demo") {
    cor = "bg-trigo";
    texto = "Modo demonstração";
    detalhe = "Dados simulados, sem RabbitMQ.";
  } else if (visao) {
    cor = "bg-ok";
    texto = `RabbitMQ ${visao.versaoRabbit ?? ""}`.trim();
    detalhe = `Conectado em ${visao.endereco}`;
  }
  return (
    <span
      title={detalhe}
      className="inline-flex items-center gap-2 rounded-full border border-linha bg-white px-3 py-1 text-xs font-medium text-tinta-suave"
    >
      <span
        className={`size-2 rounded-full ${cor} ${!erro && visao ? "animate-pulse motion-reduce:animate-none" : ""}`}
      />
      {texto}
    </span>
  );
}

function BotaoTopo() {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const aoRolar = () => setVisivel(window.scrollY > 400);
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);
  return (
    <button
      type="button"
      aria-label="Voltar ao topo da página"
      title="Voltar ao topo"
      tabIndex={visivel ? 0 : -1}
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        })
      }
      className={`fixed bottom-6 right-6 z-40 flex size-11 items-center justify-center rounded-full bg-musgo text-white shadow-lg shadow-musgo/25 transition-all hover:-translate-y-0.5 hover:bg-musgo-escuro ${
        visivel ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0"
      }`}
    >
      <ArrowUp className="size-5" aria-hidden="true" />
    </button>
  );
}

export function Layout() {
  const [vhost, setVhost] = useState("/");
  const [menuAberto, setMenuAberto] = useState(false);
  const { pathname } = useLocation();
  const { dado: visao, erro } = usePeriodico(api.visaoGeral, 5000);
  const { dado: vhosts } = usePeriodico(api.vhosts, 30000);

  useEffect(() => {
    setMenuAberto(false);
    window.scrollTo({ top: 0 });
  }, [pathname]);

  const estiloLink = ({ isActive }: { isActive: boolean }) =>
    `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      isActive ? "bg-musgo-claro text-musgo" : "text-tinta-suave hover:bg-fundo hover:text-tinta"
    }`;

  const contexto: ContextoToca = { vhost, setVhost, visao, erroConexao: erro };

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2"
      >
        Pular para o conteúdo
      </a>

      <header className="sticky top-0 z-30 border-b border-linha bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-5 sm:px-8">
          <Link to="/" aria-label="Toca, página inicial">
            <Marca />
          </Link>

          <nav aria-label="Principal" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {LINKS.map((l) => (
                <li key={l.para}>
                  <NavLink to={l.para} end={l.fim} className={estiloLink}>
                    {l.rotulo}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto hidden items-center gap-3 md:flex">
            {vhosts && vhosts.length > 1 && (
              <label className="flex items-center gap-2 text-xs text-tinta-suave">
                vhost
                <select
                  value={vhost}
                  onChange={(e) => setVhost(e.target.value)}
                  className="rounded-md border border-linha bg-white px-2 py-1 font-mono text-xs text-tinta"
                >
                  {vhosts.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <StatusConexao visao={visao} erro={erro} />
            <a
              href={REPOSITORIO}
              target="_blank"
              rel="noreferrer"
              aria-label="Código no GitHub"
              title="Código no GitHub"
              className="flex size-9 items-center justify-center rounded-md text-tinta-suave hover:bg-fundo hover:text-tinta"
            >
              <IconeGithub className="size-5" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMenuAberto((v) => !v)}
            aria-expanded={menuAberto}
            aria-controls="menu-movel"
            aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
            className="ml-auto flex size-10 items-center justify-center rounded-md hover:bg-fundo md:hidden"
          >
            {menuAberto ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>

        {menuAberto && (
          <nav id="menu-movel" aria-label="Principal" className="border-t border-linha bg-white px-5 py-3 md:hidden">
            <ul className="space-y-1">
              {LINKS.map((l) => (
                <li key={l.para}>
                  <NavLink to={l.para} end={l.fim} className={estiloLink}>
                    {l.rotulo}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="mt-3 border-t border-linha pt-3">
              <StatusConexao visao={visao} erro={erro} />
            </div>
          </nav>
        )}
      </header>

      <main id="conteudo" className="flex-1">
        <Outlet context={contexto} />
      </main>

      <footer className="border-t border-linha bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap justify-between gap-2 px-5 py-4 text-xs text-tinta-suave sm:px-8">
          <span>© {new Date().getFullYear()} Toca. Código aberto sob licença MIT.</span>
          <span>
            Desenvolvido por{" "}
            <a
              href="https://marcusguarani.com.br"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-musgo hover:underline"
            >
              Marcus Guarani
            </a>
          </span>
        </div>
      </footer>

      <BotaoTopo />
    </div>
  );
}
