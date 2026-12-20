# RK
Abra site/index.html ou sirva a pasta site por HTTP. Em Settings → Pages selecione GitHub Actions para publicar a cada push em main. Em repositórios privados, confira a disponibilidade no plano. O site pode ser público mesmo com código privado.

Os dados ficam no IndexedDB de cada navegador por endereço. Exporte uma cópia antes de mudar de endereço, limpar o navegador ou trocar de aparelho. A importação substitui os dados. A cópia contém fotos e textos sem criptografia. Guarde-a em local seguro e fora do GitHub. As fotos são redimensionadas para até 1800 pixels. Preserve os originais.

## Android
O RK para Android 7 ou posterior inclui uma cópia local da interface. Ao iniciar a atividade, procura o HTML no GitHub Pages via HTTPS. Se o download demorar mais de 1,2 segundo, abre a versão local e guarda a atualização para a próxima inicialização. A fonte e o código nativo são empacotados no APK. Para atualizar esses arquivos, instale um novo APK com a mesma assinatura. Os dados ficam no WebView do aplicativo, separados do navegador.

Para compilar, instale JDK 17, zip, Android SDK Platform 34 e Build Tools 34.0.0. Defina ANDROID_HOME e RK_KEYSTORE (caminho do arquivo de assinatura fora deste repositório) e execute `bash android/build.sh`.
