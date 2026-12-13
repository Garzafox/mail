#!/usr/bin/env bash

set -euo pipefail

if [[ -t 1 ]] && command -v tput >/dev/null 2>&1 && [[ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]]; then
  BOLD=$(tput bold); DIM=$(tput dim); RESET=$(tput sgr0)
  BLUE=$(tput setaf 4); GREEN=$(tput setaf 2); YELLOW=$(tput setaf 3)
else
  BOLD=""; DIM=""; RESET=""; BLUE=""; GREEN=""; YELLOW=""
fi

TOTAL_STAGES=0

_STAGE_INDEX=0
ENV_FILE="${ENV_FILE:-.env}"
WRITTEN_ENV=()
WRITTEN_SECRET=()
SKIPPED=()
DONE_BEFORE=()
FROM=""
ROTATE=0
_NOCLEAR=0
STAGE_KEYS=(tools checks deployment names google resend variables deploy-key release receiving sending)

_clear() {
  [[ -t 1 ]] || return 0
  if command -v tput >/dev/null 2>&1 && tput clear 2>/dev/null; then return 0; fi
  printf '\033[2J\033[3J\033[H'
}

banner() {
  _clear
  printf '\n%s%s  %s%s\n' "$BOLD" "$BLUE" "$1" "$RESET"
  printf '%s  %s stages%s\n\n' "$DIM" "$TOTAL_STAGES" "$RESET"
  printf '%s  You drive the browser; this wizard tells you exactly what to do and\n' "$DIM"
  printf '  captures the values you copy back. Stop any time with Ctrl-C and re-run\n'
  printf '  later, since it remembers values already saved.%s\n' "$RESET"
  pause "Ready to start?"
}

stage() {
  if (( _NOCLEAR )); then _NOCLEAR=0; else _clear; fi
  _STAGE_INDEX=$((_STAGE_INDEX + 1))
  printf '\n%s%s▸ Stage %s/%s · %s%s\n' \
    "$BOLD" "$BLUE" "$_STAGE_INDEX" "$TOTAL_STAGES" "$1" "$RESET"
}

say()  { printf '  %s\n' "$1"; }
step() { printf '  %s•%s %s\n' "$BLUE" "$RESET" "$1"; }
note() { printf '  %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '  %s⚠ %s%s\n' "$YELLOW" "$1" "$RESET"; }

open_url() {
  local url="$1"
  printf '  %s↗ opening%s %s\n' "$GREEN" "$RESET" "$url"
  { if   command -v wslview     >/dev/null 2>&1; then wslview "$url"
    elif command -v explorer.exe >/dev/null 2>&1; then explorer.exe "$url"
    elif command -v xdg-open    >/dev/null 2>&1; then xdg-open "$url"
    elif command -v open        >/dev/null 2>&1; then open "$url"
    else false; fi
  } >/dev/null 2>&1 || warn "couldn't open a browser, so visit it manually: $url"
}

pause() {
  printf '  %s%s%s ' "$DIM" "${1:-Press Enter to continue}" "$RESET"
  read -r _ || true
}

confirm() {
  local reply=""
  printf '  %s? %s [y/N] ' "$YELLOW" "$1"
  read -r reply || true
  [[ "$reply" =~ ^[Yy] ]]
}

_existing() {
  [[ -f "$ENV_FILE" ]] || return 1
  local line value sq="'\\''"; line=$(grep -E "^${1}=" "$ENV_FILE" | tail -n1) || return 1
  value="${line#*=}"
  if [[ "$value" == \'*\' ]]; then value="${value:1:${#value}-2}"; value="${value//"$sq"/\'}"
  elif [[ "$value" == \"*\" ]]; then
    value="${value:1:${#value}-2}"
    [[ "$value" == *[\\\$\"]* ]] && return 1
  fi
  printf '%s' "$value"
}

ask() {
  local key="$1" prompt="$2" current input s=$'\001' e=$'\002' p rc=0
  current=$(_existing "$key" || true)
  p="  $s$BOLD$e$prompt$s$RESET$e "
  [[ -n "$current" ]] && p+="$s$DIM$e[Enter keeps current]$s$RESET$e "
  read -e -r -p "$p" input || rc=1
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

ask_secret() {
  local key="$1" prompt="$2" current input rc=0
  current=$(_existing "$key" || true)
  if [[ -n "$current" ]]; then
    printf '  %s%s%s %s[Enter keeps current]%s ' "$BOLD" "$prompt" "$RESET" "$DIM" "$RESET"
  else
    printf '  %s%s%s ' "$BOLD" "$prompt" "$RESET"
  fi
  read -rs input || rc=1
  printf '\n'
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

write_env() {
  local key="$1" value="$2" tmp sq="'\\''"
  [[ -e "$ENV_FILE" ]] || (umask 077 && : > "$ENV_FILE")
  tmp=$(mktemp)
  grep -vE "^${key}=" "$ENV_FILE" > "$tmp" || true
  printf "%s='%s'\n" "$key" "${value//\'/$sq}" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"
  rm -f "$tmp"
  printf -v "$key" '%s' "$value"
  WRITTEN_ENV+=("$key")
  printf '  %s✓ wrote%s %s → %s\n' "$GREEN" "$RESET" "$key" "$ENV_FILE"
}

set_env_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --env production --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s variable %s in the GitHub Environment production\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name in the Environment production (run: gh variable set $name --env production --body <value>)")
  warn "skipped variable $name, gh not ready; set it later"
}

set_secret() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if printf '%s' "$value" | gh secret set "$name" >/dev/null 2>&1; then
      WRITTEN_SECRET+=("$name")
      printf '  %s✓ set%s GitHub secret %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub secret $name (set it manually: gh secret set $name)")
  warn "skipped GitHub secret $name: gh not ready; set it later"
}

set_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s GitHub variable %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name")
  warn "skipped GitHub variable $name, gh not ready; set it later"
}

finish() {
  _clear
  printf '\n%s%s  ✓ Setup complete%s\n' "$BOLD" "$GREEN" "$RESET"
  (( ${#WRITTEN_ENV[@]} ))    && note "wrote ${#WRITTEN_ENV[@]} value(s) to $ENV_FILE: ${WRITTEN_ENV[*]}"
  (( ${#WRITTEN_SECRET[@]} )) && note "set ${#WRITTEN_SECRET[@]} GitHub secret(s): ${WRITTEN_SECRET[*]}"
  if (( ${#SKIPPED[@]} )); then
    printf '\n'; warn "still to do by hand:"
    for s in "${SKIPPED[@]}"; do note "  - $s"; done
  fi
  if (( ${#DONE_BEFORE[@]} )); then
    printf '\n'; note "Already done before this run:"
    for s in "${DONE_BEFORE[@]}"; do note "  - $s"; done
  fi
  printf '\n'
}

usage() {
  printf 'Usage: bash %s [--from <stage>] [--rotate]\n' "$0"
  printf 'The wizard reads the live state first and skips what is already done.\n'
  printf '  --from <stage>  Skip the stages before <stage>.\n'
  printf '  --rotate        Ask again for secrets that are already set.\n'
  printf 'Stages: %s\n' "${STAGE_KEYS[*]}"
}

parse_args() {
  local key
  while (( $# )); do
    case "$1" in
      --from) [[ $# -ge 2 ]] || { usage; exit 2; }; FROM="$2"; shift 2 ;;
      --rotate) ROTATE=1; shift ;;
      -h | --help) usage; exit 0 ;;
      *) usage; exit 2 ;;
    esac
  done
  [[ -z "$FROM" ]] && return 0
  for key in "${STAGE_KEYS[@]}"; do [[ "$key" == "$FROM" ]] && return 0; done
  printf 'Unknown stage: %s\n' "$FROM"; usage; exit 2
}

run_wizard() {
parse_args "$@"

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_URL="https://mail.gggfox.com"
STAGING_URL="https://staging.mail.gggfox.com"
DOMAIN="gggfox.com"
CONVEX_CLI="convex@1.51.1"
PROD_CI_FILE="secrets/prod.ci.enc.yaml"
CONVEX_DEPLOYMENT_NAME=""
CONVEX_SITE=""
WEBHOOK_URL=""
NAMES=""
SOPS_CHANGED=0
reached=0

cd "$REPO"

gh_ready() { command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; }

convex_env() { npx -y "$CONVEX_CLI" env "$@" --deployment "$CONVEX_DEPLOYMENT_NAME"; }

refresh_names() {
  local out
  out=$(convex_env list --names-only 2>/dev/null) || return 1
  NAMES=$(printf '%s\n' "$out" | sed 's/=.*//' | sort)
}

has_name() { grep -qx "$1" <<<"$NAMES"; }

show_names() {
  local name
  for name in "$@"; do
    if has_name "$name"; then printf '  %s✓%s %s is set\n' "$GREEN" "$RESET" "$name"
    else printf '  %s✗%s %s is NOT set\n' "$YELLOW" "$RESET" "$name"; fi
  done
}

retry() {
  local try
  for try in 1 2 3; do "$@" && return 0; done
  warn "three tries failed, stop"
  exit 1
}

begin() {
  if [[ -n "$FROM" ]] && (( ! reached )); then
    if [[ "$1" == "$FROM" ]]; then reached=1
    else _STAGE_INDEX=$((_STAGE_INDEX + 1)); return 1; fi
  fi
  stage "$2"
}

already() {
  printf '  %s✓ already done%s %s\n' "$GREEN" "$RESET" "$1"
  DONE_BEFORE+=("$1")
  _NOCLEAR=1
}

wants_secret() {
  if ! has_name "$1"; then return 0; fi
  (( ROTATE ))
}

prod_var() { gh_ready || return 1; gh variable get "$1" --env production 2>/dev/null; }

sops_state() {
  local name="$1" prefix="${2:-}" value rc=0
  [[ -f "$PROD_CI_FILE" ]] && grep -q "^${name}:" "$PROD_CI_FILE" || { printf 'missing'; return; }
  command -v sops >/dev/null 2>&1 || { printf 'unknown'; return; }
  value=$(sops decrypt --extract "[\"$name\"]" "$PROD_CI_FILE" 2>/dev/null) || rc=$?
  if (( rc )); then printf 'unknown'
  elif [[ -z "$value" || "$value" == PLACEHOLDER* ]]; then printf 'placeholder'
  elif [[ -n "$prefix" && "$value" != "$prefix"* ]]; then printf 'placeholder'
  else printf 'set'; fi
  value=""
}

pipe_secret() {
  local name="$1" prefix="$2" prompt="$3" value=""
  ask_secret value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  if [[ "$value" != "$prefix"* ]]; then
    warn "the value does not start with $prefix, nothing set"
    return 1
  fi
  printf '  length: %s, prefix: %s\n' "${#value}" "$prefix"
  printf '%s' "$value" | convex_env set "$name" >/dev/null
  value=""
  refresh_names || true
  if has_name "$name"; then printf '  %s✓ set%s %s in %s\n' "$GREEN" "$RESET" "$name" "$CONVEX_DEPLOYMENT_NAME"
  else warn "$name is not in the list of names, check the Convex login"; return 1; fi
}

pipe_plain() {
  local name="$1" prompt="$2" value=""
  ask value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  printf '  length: %s\n' "${#value}"
  printf '%s' "$value" | convex_env set "$name" >/dev/null
  value=""
  refresh_names || true
  has_name "$name" && printf '  %s✓ set%s %s\n' "$GREEN" "$RESET" "$name"
}

pipe_sops() {
  local name="$1" prefix="$2" prompt="$3" value=""
  ask_secret value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  if [[ -n "$prefix" && "$value" != "$prefix"* ]]; then
    warn "the value does not start with $prefix, nothing set"
    return 1
  fi
  printf '  length: %s\n' "${#value}"
  printf '%s' "$value" \
    | node -e 'process.stdin.on("data",(d)=>process.stdout.write(JSON.stringify(String(d))))' \
    | sops set --value-stdin "$PROD_CI_FILE" "[\"$name\"]"
  value=""
  SOPS_CHANGED=1
  printf '  %s✓ wrote%s %s in %s (ciphertext)\n' "$GREEN" "$RESET" "$name" "$PROD_CI_FILE"
}

health_sha() { curl -s --max-time 15 "$1/healthz" | sed -n 's/.*"sha" *: *"\([0-9a-f]*\)".*/\1/p'; }

set_deployment_name() {
  CONVEX_DEPLOYMENT_NAME="$1"
  CONVEX_SITE="https://${CONVEX_DEPLOYMENT_NAME}.convex.site"
  WEBHOOK_URL="${CONVEX_SITE}/resend/webhook"
}

known_deployment() {
  local url name
  name=$(_existing CONVEX_PROD_DEPLOYMENT || true)
  if [[ "$name" =~ ^[a-z0-9-]+$ ]]; then printf '%s' "$name"; return 0; fi
  url=$(prod_var VITE_CONVEX_URL || true)
  if [[ "$url" =~ ^https://([a-z0-9-]+)\.convex\.cloud/?$ ]]; then printf '%s' "${BASH_REMATCH[1]}"; return 0; fi
  return 1
}

resolve_deployment() {
  local known
  if known=$(known_deployment); then
    already "production deployment name known: $known"
  else
    say "YOU DO THIS: the deployment is the production type in the project gggfox-mail."
    open_url "https://dashboard.convex.dev"
    step "Open the project gggfox-mail. Open the deployment of the type Production."
    step "If the project has none, make it. Staging is another deployment in the same project."
    step "Copy its name (words and a number, for example happy-animal-123)."
    retry ask CONVEX_PROD_DEPLOYMENT "Type the production deployment name:"
    known="$CONVEX_PROD_DEPLOYMENT"
    if [[ ! "$known" =~ ^[a-z0-9-]+$ ]]; then warn "The name has wrong characters."; exit 1; fi
  fi
  set_deployment_name "$known"
  if [[ "$(_existing CONVEX_PROD_DEPLOYMENT || true)" != "$known" ]]; then write_env CONVEX_PROD_DEPLOYMENT "$known"; fi
  if refresh_names; then
    say "Convex login works. Names in the production environment:"
    printf '%s\n' "$NAMES" | sed 's/^/    /'
  else
    warn "Convex says no. YOU DO THIS: run  cd $REPO && npx $CONVEX_CLI login  then run this wizard again."
    exit 1
  fi
}

TOTAL_STAGES=${#STAGE_KEYS[@]}

banner "Mail on production: first release to mail.gggfox.com"

if begin tools "Check the tools, the logins and the rules"; then
  say "This wizard changes ONE Convex deployment: the production one."
  say "It prints names only. It never prints a value. It does not change staging."
  for tool in npx dig curl gh sops node openssl; do
    if command -v "$tool" >/dev/null 2>&1; then printf '  %s✓%s %s found\n' "$GREEN" "$RESET" "$tool"; else warn "$tool is missing"; fi
  done
  if gh_ready; then
    printf '  %s✓%s gh is signed in\n' "$GREEN" "$RESET"
    blocked=0
    for issue in 19 20; do
      state=$(gh issue view "$issue" --json state --jq .state 2>/dev/null || true)
      if [[ "$state" == "CLOSED" ]]; then printf '  %s✓%s issue #%s is closed\n' "$GREEN" "$RESET" "$issue"
      else warn "issue #$issue is ${state:-unknown}. Finish it first."; blocked=1; fi
    done
    state=$(gh issue view 22 --json state --jq .state 2>/dev/null || true)
    note "Issue #22 is ${state:-unknown}. It holds a ruleset that production does not need. It does not block this wizard."
    if (( blocked )); then confirm "Go on anyway?" || { warn "Stop here. Finish the issues, then run this wizard again."; exit 1; }; fi
  else
    warn "gh is not signed in. YOU DO THIS: gh auth login"
    confirm "Did you finish #19 (Google client) and #20 (DNS A record)?" || { warn "Stop here. Finish them, then run this wizard again."; exit 1; }
  fi
  pause "Press Enter to go on."
fi

if begin checks "Read-only checks: staging, DNS, GitHub Environment"; then
  say "The wizard only reads here. It changes nothing."
  printf '\n  Staging serves sha: %s\n' "$(health_sha "$STAGING_URL")"
  printf '  A of mail.%s:\n    %s\n' "$DOMAIN" "$(dig +short A "mail.$DOMAIN" | tr '\n' ' ')"
  printf '  MX of %s (want: receive.forge.rmta.net.):\n    %s\n' "$DOMAIN" "$(dig +short MX "$DOMAIN" | tr '\n' ' ')"
  printf '  SPF, DKIM and DMARC:\n    %s\n    %s...\n    %s\n\n' \
    "$(dig +short TXT "send.$DOMAIN" | tr '\n' ' ')" \
    "$(dig +short TXT "resend._domainkey.$DOMAIN" | cut -c1-40)" \
    "$(dig +short TXT "_dmarc.$DOMAIN" | tr '\n' ' ')"
  if [[ -z "$(dig +short A "mail.$DOMAIN")" ]]; then
    warn "mail.$DOMAIN has no A record. Finish issue #20 first."
    confirm "Go on anyway?" || exit 1
  fi
  if gh_ready; then
    say "Variables of the GitHub Environment production (names only):"
    gh variable list --env production 2>/dev/null | cut -f1 | sed 's/^/    /' || true
  fi
  pause "Press Enter to go on."
fi

if begin deployment "Production Convex deployment"; then
  resolve_deployment
  note "Write this name in docs/runbooks/production-release.md when you merge the next pull request."
  pause "Press Enter to go on."
elif known_deployment >/dev/null; then
  resolve_deployment >/dev/null
else
  warn "The production deployment name is not known yet."
  resolve_deployment
fi

if begin names "Plain names for the production environment"; then
  missing=()
  for name in APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID; do has_name "$name" || missing+=("$name"); done
  if (( ! ${#missing[@]} )); then
    already "APP_ENV, SITE_URL, ALLOWED_EMAIL, MAIL_FROM and GOOGLE_CLIENT_ID are set in production"
  else
    say "These are not secrets. The app reads them in the Convex environment of production."
    show_names APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID
    if ! has_name APP_ENV; then
      printf '%s' "production" | convex_env set APP_ENV >/dev/null && say "set APP_ENV (production)"
    fi
    if ! has_name SITE_URL; then
      printf '%s' "$PROD_URL" | convex_env set SITE_URL >/dev/null && say "set SITE_URL ($PROD_URL)"
    fi
    has_name ALLOWED_EMAIL || { say "ALLOWED_EMAIL is the one account that may sign in."; retry pipe_plain ALLOWED_EMAIL "Type the allowed address:"; }
    has_name MAIL_FROM || { say "MAIL_FROM is the sender address. It must be on $DOMAIN."; retry pipe_plain MAIL_FROM "Type the sender address on $DOMAIN:"; }
    has_name GOOGLE_CLIENT_ID || { say "The client ID is in the Google Cloud console (issue #19)."; retry pipe_plain GOOGLE_CLIENT_ID "Paste the Google client ID:"; }
    refresh_names || true
    pause "Press Enter to go on."
  fi
fi

if begin google "Google client secret and Better Auth secret"; then
  if ! wants_secret GOOGLE_CLIENT_SECRET && ! wants_secret BETTER_AUTH_SECRET; then
    already "GOOGLE_CLIENT_SECRET and BETTER_AUTH_SECRET are set in production"
  else
    if wants_secret GOOGLE_CLIENT_SECRET; then
      say "YOU DO THIS: only you copy the Google secret."
      open_url "https://console.cloud.google.com/apis/credentials"
      step "Open the OAuth client of issue #19. Check the redirect URI: ${PROD_URL}/api/auth/callback/google"
      step "Copy the client secret (starts with GOCSPX-)."
      retry pipe_secret GOOGLE_CLIENT_SECRET "GOCSPX-" "Paste the Google client secret:"
    else
      already "GOOGLE_CLIENT_SECRET is set in production"
    fi
    if has_name BETTER_AUTH_SECRET; then
      already "BETTER_AUTH_SECRET is set in production (a new one would sign everybody out)"
    else
      say "The wizard makes a random key and sends it to Convex. You never see it."
      openssl rand -base64 48 | tr -d '\n' | convex_env set BETTER_AUTH_SECRET >/dev/null
      refresh_names || true
      show_names BETTER_AUTH_SECRET
    fi
    pause "Press Enter to go on."
  fi
fi

if begin resend "Resend: domain, API key and webhook for production"; then
  need_key=0; need_hook=0
  wants_secret RESEND_API_KEY && need_key=1
  wants_secret RESEND_WEBHOOK_SECRET && need_hook=1
  if (( ! need_key && ! need_hook )); then
    already "RESEND_API_KEY and RESEND_WEBHOOK_SECRET are set in production (use --rotate to replace)"
  else
    say "YOU DO THIS. Only you sign in. Nobody else does the sign-in or the 2FA."
    if (( need_key )); then
      open_url "https://resend.com/domains"
      step "Open the domain $DOMAIN. Sending AND Receiving must show Verified."
      confirm "Both are Verified?" || { warn "Stop here. Fix the domain, then run the wizard again."; exit 1; }
      open_url "https://resend.com/api-keys"
      step "Push Create API Key. Name: mail-production. Permission: Full access. Domain: $DOMAIN."
      step "Copy the key (starts with re_). Do not reuse the staging key."
      retry pipe_secret RESEND_API_KEY "re_" "Paste the Resend API key:"
    else
      already "RESEND_API_KEY is set in production"
    fi
    if (( need_hook )); then
      open_url "https://resend.com/webhooks"
      step "Push Add Webhook. Endpoint URL: $WEBHOOK_URL"
      step "Events: email.received, email.sent, email.delivered, email.bounced, email.complained, email.failed."
      step "Push Add. Open the new webhook. Copy the Signing Secret (starts with whsec_)."
      note "The staging webhook stays as it is. Production gets its own webhook and its own secret."
      pause "Press Enter when you have the whsec_ value copied."
      retry pipe_secret RESEND_WEBHOOK_SECRET "whsec_" "Paste the signing secret:"
    else
      already "RESEND_WEBHOOK_SECRET is set in production"
    fi
    show_names RESEND_API_KEY RESEND_WEBHOOK_SECRET GOOGLE_CLIENT_SECRET BETTER_AUTH_SECRET
  fi
fi

if begin variables "GitHub Environment production: variables"; then
  want_cloud="https://${CONVEX_DEPLOYMENT_NAME}.convex.cloud"
  vars_ok=1
  [[ "$(prod_var VITE_CONVEX_URL || true)" == "$want_cloud" ]] || vars_ok=0
  [[ "$(prod_var VITE_CONVEX_SITE_URL || true)" == "$CONVEX_SITE" ]] || vars_ok=0
  if (( vars_ok )); then
    already "VITE_CONVEX_URL and VITE_CONVEX_SITE_URL are set in the Environment production"
  else
    say "These two variables are public URLs. The wizard sets them with gh. Only the Environment production gets them."
    confirm "Set VITE_CONVEX_URL and VITE_CONVEX_SITE_URL now?" && {
      set_env_var VITE_CONVEX_URL "$want_cloud"
      set_env_var VITE_CONVEX_SITE_URL "$CONVEX_SITE"
    }
  fi
  policies=$(gh api "repos/{owner}/{repo}/environments/production/deployment-branch-policies" --jq '.branch_policies[].name' 2>/dev/null | tr '\n' ' ' || true)
  if [[ "$policies" == "main " ]]; then
    already "The Environment production accepts the branch main only"
  else
    say "YOU CHECK in GitHub: Settings, Environments, production. The branch rule must be main only."
    open_url "https://github.com/Garzafox/mail/settings/environments"
    pause "Press Enter to go on."
  fi
fi

if begin deploy-key "Deploy key into the SOPS file"; then
  key_state=$(sops_state CONVEX_DEPLOY_KEY "prod:")
  api_state=$(sops_state DOKPLOY_API_KEY)
  app_state=$(sops_state DOKPLOY_APP_ID)
  say "The keys go into $PROD_CI_FILE as ciphertext."
  if [[ "$key_state" == "set" ]] && (( ! ROTATE )); then
    already "CONVEX_DEPLOY_KEY in $PROD_CI_FILE is not a placeholder (use --rotate to replace)"
  else
    [[ "$key_state" == "unknown" ]] && warn "The wizard cannot read $PROD_CI_FILE (no sops key?). It asks for the deploy key."
    open_url "https://dashboard.convex.dev"
    step "Open the production deployment. Open Settings, then Deploy keys. Make a key."
    step "Select ALL permissions. The nightly workflow Backup off-site needs deployment:backups:create."
    step "Copy the key (starts with prod:)."
    retry pipe_sops CONVEX_DEPLOY_KEY "prod:" "Paste the deploy key:"
  fi
  note "See docs/runbooks/rollback.md, Owner setup, Production, steps 2 to 5."
  if [[ "$api_state" == "set" ]] && (( ! ROTATE )); then
    already "DOKPLOY_API_KEY in $PROD_CI_FILE is not a placeholder"
  elif confirm "Write DOKPLOY_API_KEY now?"; then retry pipe_sops DOKPLOY_API_KEY "" "Paste the Dokploy API key:"; fi
  if [[ "$app_state" == "set" ]] && (( ! ROTATE )); then
    already "DOKPLOY_APP_ID in $PROD_CI_FILE is not a placeholder"
  elif confirm "Write DOKPLOY_APP_ID now?"; then retry pipe_sops DOKPLOY_APP_ID "" "Paste the Dokploy application ID:"; fi
  if (( SOPS_CHANGED )); then
    SKIPPED+=("Commit $PROD_CI_FILE in a pull request with the label owner-merge, then merge it")
    pause "Press Enter to go on."
  fi
fi

if begin release "First release: Promote to production"; then
  prod_sha=$(health_sha "$PROD_URL" || true)
  stg_sha=$(health_sha "$STAGING_URL" || true)
  if [[ -n "$prod_sha" && "$prod_sha" == "$stg_sha" ]]; then
    already "Production serves the same sha as staging (${prod_sha:0:7})"
  else
    say "The wizard does not start the release. YOU start it, after the pull request with the SOPS file is merged."
    step "Run: cd $REPO && gh workflow run promote-production.yml --ref main"
    step "Or open GitHub, Actions, Promote to production, Run workflow."
    step "Wait until the run is green. The health gate must pass."
    step "After the first image exists, set the package mail to public (see docs/runbooks/production-release.md)."
    pause "Press Enter when the run is green."
    printf '  Production serves sha: %s\n' "$(health_sha "$PROD_URL")"
    printf '  Staging serves sha:    %s\n' "$(health_sha "$STAGING_URL")"
    confirm "Do both show the same sha?" || { warn "Stop. Read the failed run and docs/runbooks/rollback.md."; exit 1; }
  fi
fi

flag_on() { has_name "$1" && [[ "$(convex_env get "$1" 2>/dev/null)" == "true" ]]; }

if begin receiving "Turn on receiving (flag mail.ingest) and test it"; then
  if flag_on FLAG_SET_MAIL_INGEST; then
    already "Receiving is on (FLAG_SET_MAIL_INGEST is true)"
  else
    say "This sets FLAG_SET_MAIL_INGEST=true on production only. The kill switch is FLAG_KILL_MAIL_INGEST=1."
    confirm "Turn receiving on?" || exit 1
    printf '%s' "true" | convex_env set FLAG_SET_MAIL_INGEST >/dev/null
    refresh_names || true
    show_names FLAG_SET_MAIL_INGEST
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X POST -H 'content-type: application/json' --data '{}' "$WEBHOOK_URL" || true)
    say "Unsigned POST gives HTTP $code (want 401)."
    [[ "$code" == "401" ]] || warn "Not 401. Check the secret and the flag before you go on."
    say "TEST 1: YOU DO THIS."
    step "From your Gmail, send a mail to your address on $DOMAIN. Subject: production receive."
    open_url "$PROD_URL"
    step "Sign in with Google. The mail must show in the inbox within a minute."
    note "If not: Resend dashboard, Webhooks, your production endpoint, Logs."
    confirm "You see the mail in the production inbox?" || { warn "Stop. Do not turn on sending. Use the kill switch if needed."; exit 1; }
  fi
fi

if begin sending "Turn on sending (flag mail.send) and test it"; then
  if flag_on FLAG_SET_MAIL_SEND; then
    already "Sending is on (FLAG_SET_MAIL_SEND is true)"
  else
    say "This sets FLAG_SET_MAIL_SEND=true on production only. The kill switch is FLAG_KILL_MAIL_SEND=1."
    has_name MAIL_FROM || { warn "MAIL_FROM is not set. Sending stays refused."; exit 1; }
    confirm "Turn sending on?" || exit 1
    printf '%s' "true" | convex_env set FLAG_SET_MAIL_SEND >/dev/null
    refresh_names || true
    show_names FLAG_SET_MAIL_SEND
    say "TEST 2: YOU DO THIS."
    step "In the production app, reply to the test mail to your Gmail."
    step "Check that the status shows sent, then delivered."
    step "In Gmail open the mail, then More, Show original. SPF, DKIM and DMARC must all say PASS."
    confirm "The mail arrived and all three say PASS?" || warn "Not done. Read docs/runbooks/production-release.md, Kill switches."
  fi
fi

_clear
show_names APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET BETTER_AUTH_SECRET RESEND_API_KEY RESEND_WEBHOOK_SECRET FLAG_SET_MAIL_INGEST FLAG_SET_MAIL_SEND
say "Next: tell the agent the production deployment name, so it records it in the runbook. Close the open owner issues."
pause "Press Enter to finish."

finish
}

run_wizard "$@"; exit
