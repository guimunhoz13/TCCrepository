# Evidências da atividade B2

As capturas desta atividade devem mostrar o ambiente realmente executado.
As imagens antigas de `docs/evidencias/compose-*` pertencem à atividade anterior.

Execute `node scripts/evidencias-b2.mjs k8s --testar-alerta` após subir o kind e
os port-forwards. Para Compose, use `compose` como argumento. O guia completo
está em [atividade-b2-observabilidade.md](../../atividade-b2-observabilidade.md).

O workflow [B2 - Containers, Kubernetes e observabilidade](https://github.com/guimunhoz13/TCCrepository/actions/workflows/observability.yml)
publica os artifacts com dashboard, regras, nós, recursos, Deployment e e-mail
de alerta. Consulte o job correspondente antes de tratar um print como aprovado.

Os prints Kubernetes são renderizações da saída real de `kubectl`, acompanhadas
dos arquivos de texto e da identificação do contexto. Nenhum cluster ou número
de réplicas é desenhado ou inventado pelo script.
