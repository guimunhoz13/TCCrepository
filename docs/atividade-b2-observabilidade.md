# Atividade B2 — LexNexo em containers e Kubernetes

Branch: `feat/b2-docker-kubernetes-observability`.

## Correspondência com o enunciado

| Requisito | Implementação | Evidência produzida |
| --- | --- | --- |
| Projeto em imagens Docker | `backend/Dockerfile` (Django/Gunicorn) e `frontend/Dockerfile` (Next.js standalone), usuários sem privilégios | Build e logs do CI |
| Dependências em imagens prontas | PostgreSQL, Redis, Prometheus, Grafana, cAdvisor e Mailpit | Targets, containers e pods em execução |
| Docker Compose | `compose.observability.yaml`, migração antes da API, healthchecks e volumes | `compose-ps.txt`, dashboard |
| Kubernetes | `kustomization.yaml`, namespace, StatefulSet, Deployments, Job, Services, PVCs, Secrets e RBAC | Prints dos nós, recursos e Deployment |
| Prometheus | Scrape da API e dos containers via cAdvisor; no k8s usa cAdvisor do kubelet e kube-state-metrics | `targets.json`, CPU, memória e métricas HTTP |
| Grafana com alertas | Dashboard e quatro regras provisionados; envio SMTP capturado no Mailpit | Prints das regras, alerta disparado e e-mail recebido |

## Arquitetura

```mermaid
flowchart LR
    Navegador --> Next[Frontend Next.js :3000]
    Next -->|/api| API[Django e Gunicorn :8000]
    API --> DB[(PostgreSQL)]
    API --> Cache[(Redis)]
    Prom[Prometheus] -->|/metrics/| API
    Prom --> CAD[cAdvisor: CPU e memória dos containers]
    Prom --> KSM[kube-state-metrics: réplicas no Kubernetes]
    Graf[Grafana :3001] --> Prom
    Graf -->|SMTP: alertas| Mail[Mailpit :8025]
```

O Compose original e os materiais do LabEx continuam preservados. Esta stack
usa banco e volumes próprios e não depende do Supabase nem de credenciais do
piloto. As funcionalidades opcionais de IA, DataJud e push precisam das suas
respectivas integrações para funcionar.

## Executar com Docker Compose

Requisitos: Docker Engine em Linux ou Docker Desktop com containers Linux,
Compose v2 e Node.js 22. Para capturar os prints, instale também as dependências
do frontend e Chromium.

No PowerShell, Bash ou terminal do VS Code, na raiz do repositório:

```bash
node scripts/preparar-observabilidade.mjs
docker compose --env-file .env.observability -f compose.observability.yaml config --quiet
docker compose --env-file .env.observability -f compose.observability.yaml up --build -d --wait --wait-timeout 240
docker compose --env-file .env.observability -f compose.observability.yaml ps -a
```

O script gera três segredos aleatórios em `.env.observability`, ignorado pelo
Git, e preserva os valores existentes nas próximas execuções. O serviço
`migrate` deve encerrar com código **0**; é uma tarefa de inicialização.

| Serviço | Endereço local |
| --- | --- |
| LexNexo | http://localhost:3000 |
| Grafana | http://localhost:3001 |
| Prometheus e targets | http://localhost:9090/targets |
| Mailpit, caixa de e-mails de alerta | http://localhost:8025 |

Entre no Grafana como `admin`. Consulte `GF_SECURITY_ADMIN_PASSWORD` no arquivo
local `.env.observability`. O dashboard fica em **Dashboards → LexNexo**; as
regras ficam em **Alerting → Alert rules**. Aguarde pelo menos duas coletas
(30 segundos) para visualizar taxas. As métricas HTTP surgem depois que a API
recebe tráfego. O painel de réplicas Kubernetes fica sem dados no Compose.

É possível cadastrar um escritório pela interface. Para usar os dados sintéticos
existentes, escolha uma senha exclusiva para a demonstração:

```bash
docker compose --env-file .env.observability -f compose.observability.yaml exec backend python manage.py popular_demo --senha 'EscolhaUmaSenhaForteAqui'
```

Não use `--recriar` em bancos que contenham dados a preservar.

Para encerrar mantendo os dados:

```bash
docker compose --env-file .env.observability -f compose.observability.yaml down
```

## Executar no Kubernetes com kind

Requisitos adicionais: `kubectl`, `kind` e Bash (Linux, WSL ou Git Bash).
O cluster de demonstração tem dois nós e usa a StorageClass padrão do kind.
No Windows, configure o Docker Desktop com containers Linux antes de começar.

```bash
bash scripts/subir-kind.sh
```

O script constrói e carrega as duas imagens no kind, cria o cluster
`lexnexo-b2`, o namespace `lexnexo` e o Secret a partir de `.env.observability`.
Em seguida aplica os manifests e aguarda as migrações e os rollouts. Todos os
comandos usam explicitamente o contexto `kind-lexnexo-b2`.

Abra cada port-forward em um terminal separado e mantenha-os em execução:

```bash
kubectl --context kind-lexnexo-b2 -n lexnexo port-forward service/frontend 3000:3000
kubectl --context kind-lexnexo-b2 -n lexnexo port-forward service/grafana 3001:3000
kubectl --context kind-lexnexo-b2 -n lexnexo port-forward service/prometheus 9090:9090
kubectl --context kind-lexnexo-b2 -n lexnexo port-forward service/mailpit 8025:8025
```

Use os mesmos endereços do Compose. Encerre o Compose antes para liberar as
portas. Para inspecionar o cluster e o Deployment:

```bash
kubectl --context kind-lexnexo-b2 get nodes -o wide
kubectl --context kind-lexnexo-b2 -n lexnexo get deployments,statefulsets,pods,services,pvc
kubectl --context kind-lexnexo-b2 -n lexnexo describe deployment backend
```

O PostgreSQL usa StatefulSet com PVC próprio. A API aguarda o Job de migração;
liveness verifica o processo e readiness consulta PostgreSQL e Redis. Os
arquivos enviados pela aplicação, os dados de monitoramento e o Mailpit têm
PVCs. O backend tem uma réplica e estratégia Recreate por usar mídia em volume
ReadWriteOnce. Para múltiplas réplicas em produção, configure armazenamento de
arquivos compartilhado (o projeto já aceita S3) e adapte a estratégia.

No Kubernetes, o Prometheus descobre cada pod da API individualmente. A coleta
dos containers usa o endpoint cAdvisor do kubelet por proxy autenticado da API
Kubernetes; o RBAC permite leitura de pods e acesso aos nós. O
kube-state-metrics só lê os recursos necessários no namespace `lexnexo`.

## Métricas e alertas

- `lexnexo_http_requests_total{method,route,status}`: volume de respostas.
- `lexnexo_http_request_duration_seconds_bucket`: histograma de latência.
- `container_cpu_usage_seconds_total`: consumo de CPU dos containers.
- `container_memory_working_set_bytes`: memória dos containers.
- `kube_deployment_status_replicas_available`: réplicas por Deployment no k8s.

As rotas usam os padrões resolvidos do Django, como `<int:pk>`. IDs reais,
usuários, conteúdo jurídico e query strings não viram labels. Scrapes e probes
não entram nas métricas de tráfego. O Gunicorn usa um worker e quatro threads;
não aumente o número de workers sem configurar a agregação multiprocesso do
cliente Prometheus.

| Regra no Grafana | Condição | Duração mínima |
| --- | --- | --- |
| API indisponível | Falta de scrape da API | 1 minuto |
| Erros HTTP acima de 5% | Proporção de respostas 5xx maior que 0,05 | 2 minutos |
| Latência p95 acima de 1 segundo | Percentil 95 maior que 1 s | 2 minutos |
| Container acima de 512 MiB | Working set maior que 536.870.912 bytes | 2 minutos |

As regras são avaliadas a cada 30 segundos. O Grafana envia notificações de
disparo e resolução para `alertas@lexnexo.local`, via SMTP no Mailpit. A mensagem
recebida na caixa local comprova o envio sem depender de um provedor externo.

## Gerar os prints da entrega

Instale o navegador uma vez:

```bash
npm ci --prefix frontend
cd frontend
npx playwright install chromium
cd ..
```

Com o ambiente escolhido em execução:

```bash
node scripts/evidencias-b2.mjs compose --testar-alerta
# Ou, com o kind e os quatro port-forwards ativos:
node scripts/evidencias-b2.mjs k8s --testar-alerta
```

O teste produz tráfego de leitura, verifica o proxy, as coletas reais de CPU e
memória, o dashboard e as quatro regras. A opção `--testar-alerta` interrompe a
API temporariamente nessa stack acadêmica, aguarda um e-mail **FIRING** e
restaura a API em `finally`. Sem essa opção, a captura não interrompe a API.

Os arquivos ficam em `docs/evidencias/b2/geradas/compose/` ou `k8s/`:

1. `01-grafana-dashboard.png`: métricas da aplicação e dos containers.
2. `02-grafana-regras.png`: regras provisionadas.
3. `03-kubernetes.png`: saída real de `kubectl get nodes`.
4. `04-kubernetes.png`: Deployments, StatefulSets, pods, Services e PVCs.
5. `05-kubernetes.png`: descrição do Deployment da API.
6. `06-alerta-disparado.png` e `07-email-recebido.png`: disparo e envio SMTP.

Os três prints Kubernetes são capturas de uma página que exibe, sem alterar os
resultados, a saída real dos comandos, com data e contexto. Os arquivos `.txt`
originais ficam ao lado. `targets.json` e `validacao.json` registram os targets,
o commit e as verificações concluídas. O script falha se não encontrar métricas
reais ou se o alerta não chegar. As pastas geradas não são versionadas
automaticamente; revise os prints e entregue-os no portal da disciplina.

## Executar e baixar pelo GitHub Actions

Após publicar a branch, abra **Actions → B2 - Containers, Kubernetes e
observabilidade**. O workflow roda em cada alteração relevante da branch e
também aceita **Run workflow**. Cada ambiente sobe em um runner Linux efêmero;
não precisa cadastrar secrets do projeto. Ao final, baixe os artifacts
`evidencias-b2-compose` e `evidencias-b2-k8s`.

Os artifacts só comprovam sucesso quando o job e `validacao.json` indicarem
conclusão. Em caso de falha, o mesmo artifact contém logs para diagnóstico.

## Escopo do ambiente

Esta configuração entrega um laboratório reproduzível, com acesso HTTP local.
Para expor a aplicação ao público, configure domínio, TLS no ingresso,
redirecionamento HTTPS, destinos de notificação, política de backups e recursos
adequados à carga. Os volumes persistem entre reinícios, mas não substituem
backups. Excluir o cluster kind também exclui seus dados.

Referências: [cAdvisor no Prometheus](https://prometheus.io/docs/guides/cadvisor/),
[provisionamento de alertas Grafana](https://grafana.com/docs/grafana/latest/alerting/set-up/provision-alerting-resources/file-provisioning/),
[persistência no Kubernetes](https://kubernetes.io/docs/tasks/run-application/run-single-instance-stateful-application/).
