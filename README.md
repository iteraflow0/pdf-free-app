# PDF Free

Leitor de PDF rápido, **100% offline**, gratuito, sem anúncios, sem login e sem coleta de dados.

- **Download e guia de instalação:** https://aplicativos.iteraflow.com.br/pdf-free/
- **Versão Web / iPhone (PWA):** https://pdf-free-pwa.pages.dev/
- **Política de Privacidade:** https://pdf-free-pwa.pages.dev/privacidade

## Recursos (v1.2.3)
- Abertura nativa no Android (`ACTION_VIEW` para `application/pdf` -> **Abrir com / Sempre** e `ACTION_SEND` -> menu **Compartilhar** do WhatsApp).
- **Zero permissão de `INTERNET`** no APK Android (prova técnica de funcionamento 100% offline).
- **Busca de texto** dentro do PDF com navegação entre ocorrências e destaque da página.
- **Páginas favoritas** salvas localmente por documento (IndexedDB) junto com a última página lida.
- **Assinatura desenhada** com dedo/mouse aplicada direto no PDF (`pdf-lib`, MIT).
- **Ferramentas PDF offline:** juntar PDFs (com reordenação), dividir/extrair páginas (`1-3, 5`), fotos para PDF (A4) e comprimir PDF.
- Zoom por botões e pinça, salto rápido de página, modo noturno e suporte a PDFs protegidos por senha.
- Renderização local com Mozilla `pdfjs-dist` e manipulação com `pdf-lib` (zero CDN, zero envio para servidores).

- **Assinatura fixa oficial** no Android (atualizações da v1.2.1+ instalam por cima sem desinstalar) e build `release` otimizado com R8 (~3,8 MB).
- *Planejado para futura versão: OCR pesquisável de fotos em português (mantido fora para preservar o APK leve).*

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
