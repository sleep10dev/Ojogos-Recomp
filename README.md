# O Jogos Reborn

O Jogos Reborn é um projeto independente e de código aberto que busca preservar a experiência do clássico portal brasileiro O Jogos.

O projeto reconstrói a estrutura original do site, mantendo seu catálogo de jogos, categorias e identidade visual, com uma interface moderna, responsiva e compatível com diferentes dispositivos.



# Sobre o projeto

O objetivo é preservar parte da história dos jogos online no Brasil, mantendo o acesso organizado a milhares de jogos que fizeram parte da experiência de muitos jogadores.

O site foi desenvolvido com HTML, CSS e JavaScript, sem dependências de produção ou frameworks. Os jogos são carregados diretamente dos provedores oficiais, sem redistribuição dos arquivos originais.

Números do projeto

Estatística

Quantidade

Jogos catalogados

5.767

Categorias

424

Grupos de categorias

16

Páginas geradas

6.198

Jogos com player integrado

5.765

Dependências de produção

0

# Funcionalidades

Catálogo com milhares de jogos, descrições e capas.

424 categorias organizadas em 16 grupos.

Página inicial inspirada no portal original.

Busca rápida com filtros por categoria.

Sistema de favoritos e histórico de jogos.

Páginas individuais para cada jogo.

Jogos relacionados e informações detalhadas.

Interface responsiva para computadores, tablets e celulares.

Suporte a instalação como aplicativo (PWA).

Recursos de navegação offline após o primeiro carregamento.

Carregamento otimizado para melhor desempenho.

Compatibilidade

O projeto foi desenvolvido para funcionar em diferentes plataformas:

Windows

Linux

macOS

Android

iOS

Também possui suporte a navegadores modernos e pode ser utilizado como aplicativo desktop por meio do Electron.

# Preservação e direitos autorais

O Jogos Reborn é um projeto independente, sem fins comerciais e sem afiliação oficial com a Azerion, GameDistribution ou os desenvolvedores dos jogos.

Os arquivos originais dos jogos não são redistribuídos. A execução acontece por meio dos players e embeds disponibilizados pelos respectivos provedores.

Marcas, jogos e demais conteúdos originais pertencem aos seus respectivos proprietários.

O projeto tem como finalidade preservar a organização e a acessibilidade de um portal histórico de jogos online.

# Downloads

Os aplicativos prontos são publicados em Releases:

Android: OJogosReborn.apk (Android 6.0+, site completo embutido)

Windows: OJogosReborn-setup-1.0.0.exe (instalador) e OJogosReborn-portable-1.0.0.exe (portátil)

Cada arquivo tem seu hash no SHA256SUMS.txt da mesma release.

# Como executar

Na web, com um servidor local: `npm start` e abra http://127.0.0.1:4181/

No Windows, basta abrir `Iniciar O Jogos.bat` (ou `./iniciar-o-jogos.sh` no Linux/macOS).

Desktop (Electron):

```
npm i -D electron electron-builder
npm run desktop
npm run dist:desktop
```

O `dist:desktop` gera o instalador e a versão portátil em `dist/desktop`, já com o ícone do aplicativo.

Android: os ícones do APK já estão em `android/app/src/main/res/`; os comandos de empacotamento estão em `android/README.md`.

Pipeline de preservação e testes: `_build/` (`crawl.mjs`, `build.mjs`, `test.mjs`). Para verificar o site no navegador: `npm test`.

# Ícones

O `.ico` do EXE, os mipmaps do APK e os ícones do PWA são gerados a partir de uma única imagem quadrada:

```
npm run icons -- "caminho\icone.png"
```

# Créditos

Portal original: O Jogos

Provedores: Azerion / GameDistribution

Tipografia: Dosis e Open Sans

Este projeto é uma reconstrução independente, desenvolvida com o objetivo de preservar a memória e a experiência de um dos portais de jogos mais conhecidos do Brasil.
