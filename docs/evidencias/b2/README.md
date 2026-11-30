# Evidências da atividade B2

Entrega validada em **30/11/2026**, com execução real no GitHub Actions.

## Prints para entregar

| Evidência | Docker Compose | Kubernetes |
| --- | --- | --- |
| Dashboard Grafana | [Dashboard](compose/01-grafana-dashboard.png) | [Dashboard e réplicas](kubernetes/01-grafana-dashboard.png) |
| Quatro regras de alerta | [Regras](compose/02-grafana-regras.png) | [Regras](kubernetes/02-grafana-regras.png) |
| Nós do cluster | — | [Dois nós Ready](kubernetes/03-kubernetes.png) |
| Recursos implantados | [Containers](compose/compose-ps.txt) | [Deployments, pods, Services e volumes](kubernetes/04-kubernetes.png) |
| Deployment da API | — | [Deployment disponível](kubernetes/05-kubernetes.png) |
| Alerta disparado | [API indisponível](compose/06-alerta-disparado.png) | [API indisponível](kubernetes/06-alerta-disparado.png) |
| E-mail recebido | [Mailpit](compose/07-email-recebido.png) | [Mailpit](kubernetes/07-email-recebido.png) |

O teste interrompeu a API do laboratório e aguardou **um novo e-mail FIRING**
no Mailpit; depois restaurou o serviço. A mensagem foi enviada pelo Grafana via
SMTP e recebida pelo capturador local. O painel de réplicas Kubernetes fica sem
dados quando o mesmo dashboard é aberto no Compose.

[Relatório de validação](VALIDACAO.md) ·
[Guia de execução](../../atividade-b2-observabilidade.md)

## Reproduzir as evidências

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
