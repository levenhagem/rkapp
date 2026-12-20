# RK

Abra https://levenhagem.github.io/rkapp/ ou instale o APK. O modo local grava no IndexedDB do navegador ou WebView. Antes de mudar de aparelho, use Baixar cópia e guarde o JSON fora do GitHub. Ele contém fotos e textos sem criptografia. As fotos são redimensionadas para até 1800 pixels.

## Espaço do casal

Em Conectar casal, crie a primeira conta com o código de ativação. A primeira pessoa gera o convite da segunda. Cada convite dura 24 horas e substitui o anterior. Os códigos são de uso único. Guarde o usuário e a senha em um gerenciador de senhas. O login usa um identificador interno sem caixa de e-mail.

Use Compartilhar dados locais em cada aparelho que tenha registros a transferir. Se ambos já têm uma cópia dos mesmos registros, importe só uma vez. A importação conectada adiciona os itens, a importação local substitui a base local. O espaço compartilhado permite edição e exclusão por qualquer membro. Após a exclusão de um registro, o arquivo privado pode continuar no Storage. A sincronização replica exclusões e não substitui cópias de segurança independentes.

O app sincroniza aberto e conectado. Aguarde a indicação Sincronizado antes de sair. Alterações offline no mesmo item podem gerar uma cópia para revisão. Os avisos de recadinhos aparecem no app aberto. Cada pessoa pode definir sua foto de perfil e dar sua nota de cinema.

Os arquivos são privados por políticas de acesso. Administradores do projeto têm acesso técnico. Não há criptografia ponta a ponta. A cápsula é ocultada pela interface. O APK possui armazenamento separado do navegador. No GitHub Pages, sites sob o mesmo domínio compartilham a origem do navegador. Prefira o APK para dados privados.

## Desenvolvimento
Edite client/template.html, client/sync.js ou client/ui.css e execute `python client/build.py` para atualizar site/index.html antes de publicar. O cliente supabase-js 2.57.4 está incorporado para funcionar no APK offline. O GitHub Actions publica a pasta site a cada push na main.

Projeto Supabase dedicado a um casal. As políticas e funções estão em supabase/migrations. A função rk-register usa a chave de serviço fornecida pelo ambiente Supabase no servidor e valida o código antes de criar a conta. Nunca coloque chaves privilegiadas nem códigos de ativação no GitHub.

Para compilar, instale JDK 17, zip, Android SDK Platform 34 e Build Tools 34.0.0. Defina ANDROID_HOME e RK_KEYSTORE fora do repositório e execute `bash android/build.sh`. Preserve a chave de assinatura para futuras versões.
