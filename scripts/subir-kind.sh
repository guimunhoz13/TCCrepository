#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for tool in docker kubectl kind node; do
  command -v "$tool" >/dev/null || { echo "Instale $tool antes de continuar."; exit 1; }
done
node scripts/preparar-observabilidade.mjs
docker compose --env-file .env.observability -f compose.observability.yaml build backend frontend
if ! kind get clusters | grep -qx lexnexo-b2; then
  kind create cluster --name lexnexo-b2 --config deploy/kind.yaml --wait 180s
fi
kind load docker-image lexnexo-backend:b2 lexnexo-frontend:b2 --name lexnexo-b2
# Contexto explícito em todos os comandos; nunca usa o contexto de produção.
k=(kubectl --context kind-lexnexo-b2)
"${k[@]}" create namespace lexnexo --dry-run=client -o yaml | "${k[@]}" apply -f -
"${k[@]}" -n lexnexo create secret generic lexnexo-secrets \
  --from-env-file=.env.observability --dry-run=client -o yaml | "${k[@]}" apply -f -
"${k[@]}" -n lexnexo delete job migrate --ignore-not-found
"${k[@]}" apply -k .
"${k[@]}" -n lexnexo rollout status statefulset/db --timeout=300s
"${k[@]}" -n lexnexo wait --for=condition=complete job/migrate --timeout=300s
for app in backend frontend redis prometheus grafana mailpit kube-state-metrics; do
  "${k[@]}" -n lexnexo rollout status "deployment/$app" --timeout=300s
done
"${k[@]}" get nodes -o wide
"${k[@]}" -n lexnexo get deployments,statefulsets,pods,services,pvc
echo 'Cluster pronto. Abra os port-forwards descritos em docs/atividade-b2-observabilidade.md.'
