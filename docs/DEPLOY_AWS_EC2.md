# Deploying IBLOS on AWS Free Tier (Single EC2 + Docker Compose)

This guide deploys the full **IBLOS** stack (Vue 3 frontend, Fastify API, PostgreSQL 16, Redis 7, and Caddy reverse proxy with automatic HTTPS) on a single **AWS Free Tier EC2** instance (`t3.micro` or `t2.micro`).

---

## 1. Launch a Free-Tier EC2 Instance

1. Open the **AWS Console -> EC2 -> Launch instance** in **`ap-southeast-3` (Jakarta)** (recommended for Indonesian UU PDP data residency and low latency).
2. **AMI:** Ubuntu Server 24.04 LTS (64-bit x86).
3. **Instance type:** `t3.micro` (Free Tier eligible — 2 vCPU, 1 GB RAM).
4. **Key pair:** Create or select an `.pem` SSH key pair.
5. **Storage:** `20 GB` gp3 (Free Tier includes up to 30 GB EBS).
6. **Security Group (Firewall) Inbound Rules:**
   - `SSH (22)` — Your IP only
   - `HTTP (80)` — `0.0.0.0/0`
   - `HTTPS (443)` — `0.0.0.0/0`
   - Do **not** expose `3001`, `5432`, or `6379` publicly.

---

## 2. SSH into EC2 and Add 2 GB Swap (Critical for 1 GB RAM)

`t3.micro` has 1 GB RAM, which can run out of memory during `npm ci` / Vite builds. Adding a 2 GB swap file prevents OOM kills:

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>

sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

---

## 3. Install Docker & Docker Compose

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

docker --version
docker compose version
```

---

## 4. Clone the Repo & Configure `.env.prod`

```bash
git clone <YOUR_IBLOS_GIT_REPO_URL> iblos
cd iblos
cp .env.prod.example .env.prod
```

Generate a strong `JWT_SECRET` and edit `.env.prod`:

```bash
openssl rand -hex 32
nano .env.prod
```

Update at minimum:
- `POSTGRES_PASSWORD` (and matching password inside `DATABASE_URL`)
- `JWT_SECRET` (paste the 64-char hex string from `openssl rand -hex 32`)
- `SITE_ADDRESS`:
  - **Without a domain (HTTP via IP):** keep `SITE_ADDRESS=":80"` and set `CORS_ORIGIN="http://<EC2_PUBLIC_IP>"`
  - **With a domain (automatic Let's Encrypt HTTPS):** point an `A` DNS record to `<EC2_PUBLIC_IP>`, set `SITE_ADDRESS="los.yourdomain.com"`, and `CORS_ORIGIN="https://los.yourdomain.com"`

---

## 5. Build & Start the Stack

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Check container status (wait until `iblos-backend` shows `healthy`):

```bash
docker compose -f docker-compose.prod.yml ps
```

---

## 6. Run Prisma Migrations (and Optional Seed)

Apply all PostgreSQL migrations:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend npm run db:migrate
```

*(Optional — only for initial demo/staging data)* Seed deterministic RBAC staff and test fixtures:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend npm run db:seed
```

---

## 7. Verify Deployment

- Health check: `curl http://<EC2_PUBLIC_IP>/health` (or `https://los.yourdomain.com/health`)
- Open `http://<EC2_PUBLIC_IP>` (or `https://los.yourdomain.com`) in your browser.
- Tail logs if needed:
  ```bash
  docker compose -f docker-compose.prod.yml logs -f backend web
  ```

---

## 8. Updating Your Deployment Later

```bash
cd ~/iblos
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend npm run db:migrate
```

---

## Optional: Offload PostgreSQL to AWS RDS Free Tier

If you prefer using **Amazon RDS PostgreSQL 16 (`db.t4g.micro` Single-AZ, Free Tier)** instead of running Postgres in Docker:
1. Create the RDS instance in the same VPC as your EC2 and allow inbound port `5432` from the EC2 Security Group only.
2. Replace `DATABASE_URL` in `.env.prod` with your RDS endpoint (`?schema=public&sslmode=require`).
3. Remove the `postgres` service (and `depends_on: postgres`) from `docker-compose.prod.yml`.
