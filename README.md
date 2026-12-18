# SS PREAH — Diário de Bordo

Aplicativo PWA particular para Android. Feito com HTML, CSS e JavaScript puro, sem backend.

## O que já funciona
- Painel inicial com foto de capa personalizável.
- Cadastro, edição e exclusão de passeios.
- Histórico de manutenção e responsáveis.
- Abastecimentos e resumo de litros/valores.
- Despesas e resumo financeiro.
- Galeria de fotos escolhidas no próprio celular.
- Gastronomia a bordo.
- Cadastro de destinos e link de mapa.
- Checklist pré-navegação e histórico.
- Cadastro de pessoas.
- Dados básicos da embarcação.
- Exportação e restauração de backup JSON.
- PWA com cache para abrir offline depois do primeiro acesso.

## Executar no computador
Não abra `index.html` diretamente com duplo clique, pois IndexedDB e Service Worker precisam de um servidor local.

Com Python instalado, abra o terminal dentro da pasta do projeto e execute:

```bash
python -m http.server 8000
```

Depois abra `http://localhost:8000`.

## Publicar gratuitamente com GitHub Pages
1. Crie um repositório no GitHub, por exemplo `ss-preah`.
2. Envie todos os arquivos e pastas deste projeto para a raiz do repositório.
3. No GitHub, entre em **Settings > Pages**.
4. Em **Build and deployment**, escolha **Deploy from a branch**.
5. Selecione a branch `main` e a pasta `/ (root)`, depois salve.
6. Aguarde a publicação e abra o endereço informado pelo GitHub Pages no Android.
7. No Chrome, use o menu ⋮ > **Adicionar à tela inicial** ou **Instalar app**.

## Como os dados são guardados
Registros e fotos são armazenados no IndexedDB do navegador, no aparelho em que o app é usado. Não existe sincronização automática entre dispositivos. Se o navegador limpar os dados do site, os registros podem ser perdidos. Use **Mais > Backup e ajustes > Exportar backup** regularmente e guarde o arquivo em outro local.

O arquivo de backup inclui fotos e pode ficar grande. Para restaurar, abra o app no aparelho de destino, entre em Backup e ajustes, selecione o JSON e escolha Restaurar. A restauração substitui os dados locais atuais.

## Observações
- O app é uma primeira versão funcional e deve ser testado com dados fictícios antes de guardar registros importantes.
- O checklist é apenas um apoio organizacional; não substitui inspeção, treinamento, documentação ou orientações oficiais de segurança náutica.
- Para uso offline, abra o app ao menos uma vez com internet para que os arquivos principais sejam armazenados em cache.
- A primeira foto de capa é a imagem fornecida pelo usuário. Ela pode ser trocada pelo botão **Trocar capa**.
