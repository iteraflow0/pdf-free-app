# PDF Free

Leitor de PDF rápido, **100% offline**, gratuito, sem anúncios, sem login e sem coleta de dados.

- **Download e guia de instalação:** https://aplicativos.iteraflow.com.br/pdf-free/
- **Versão Web / iPhone (PWA):** https://pdf-free-pwa.pages.dev/
- **Política de Privacidade:** https://pdf-free-pwa.pages.dev/privacidade

## Recursos (v1.0)
- Abertura nativa no Android (`ACTION_VIEW` para `application/pdf` -> **Abrir com / Sempre** e `ACTION_SEND` -> menu **Compartilhar** do WhatsApp).
- Histórico local de até 20 PDFs recentes (IndexedDB) com retomada automática da última página lida.
- Zoom por botões e pinça, salto rápido de página, modo noturno e suporte a PDFs protegidos por senha.
- Renderização local com Mozilla `pdfjs-dist` (zero CDN, zero envio para servidores).

## Como instalar
### Android (APK direto)
1. Baixe `pdf-free.apk` em **Releases** ou em https://aplicativos.iteraflow.com.br/pdf-free/.
2. Autorize **"Instalar apps desconhecidos"** se o Android pedir.
3. Toque em qualquer PDF no WhatsApp ou Arquivos -> **PDF Free** -> **Sempre**.

### iPhone (Safari / PWA)
1. Abra https://pdf-free-pwa.pages.dev/ no **Safari**.
2. Toque em **Compartilhar** -> **Adicionar à Tela de Início**.

## Licença
Código próprio licenciado sob **MIT** — veja [LICENSE](LICENSE). Dependências de terceiros (como `pdfjs-dist` e `@capacitor/*`) mantêm suas próprias licenças (Apache-2.0 / MIT).
