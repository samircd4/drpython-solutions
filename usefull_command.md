# 🛠️ Useful VPS & Docker Commands

> Reference sheet for managing the Django + Next.js project on a VPS with Docker.

---

## ⚠️ Common Mistakes

```bash
# ❌ WRONG — 'compose' alone is not a command
compose exec backend uv run manage.py migrate

# ✅ CORRECT — always prefix with 'docker'
docker compose exec backend uv run manage.py migrate

# If you have the older standalone tool (docker-compose v1):
docker-compose exec backend uv run manage.py migrate

# Check which version you have
docker compose version       # Plugin (v2, preferred)
docker-compose --version     # Standalone (v1, older)
```

### 💡 Add these aliases to your ~/.zshrc or ~/.bashrc for shorthand

```bash
alias dc="docker compose"
alias dce="docker compose exec"
alias dcr="docker compose restart"
alias dcd="docker compose down"
alias dcu="docker compose up -d"
alias dcb="docker compose up -d --build"
alias dcl="docker compose logs -f"

# Then you can run:
dce backend uv run manage.py migrate
dce backend uv run manage.py prune_guest_chats --days=30
```

> Apply aliases immediately: `source ~/.zshrc`

---

## 🐳 Docker — General

```bash
# List all running containers
docker ps

# List all containers (including stopped)
docker ps -a

# List all images
docker images

# Remove all stopped containers
docker container prune -f

# Remove unused images, networks, volumes
docker system prune -af --volumes

# Inspect a container (full details)
docker inspect <container_name_or_id>

# Follow logs of a container (live)
docker logs -f <container_name>

# View last 100 lines of logs
docker logs --tail 100 <container_name>

# Exec into a running container (bash shell)
docker exec -it <container_name> bash

# Exec into a container with sh (if bash not available)
docker exec -it <container_name> sh

# Stop a container
docker stop <container_name>

# Start a stopped container
docker start <container_name>

# Restart a container
docker restart <container_name>

# Remove a container (must be stopped first)
docker rm <container_name>

# Remove an image
docker rmi <image_name>:<tag>

# Copy file from container to host
docker cp <container_name>:/path/in/container /host/path

# Copy file from host to container
docker cp /host/path <container_name>:/path/in/container
```

---

## 🐋 Docker Compose

```bash
# Start all services in detached mode
docker compose up -d

# Rebuild images and start
docker compose up -d --build

# Stop all services
docker compose down

# Stop and remove volumes (⚠️ deletes DB data)
docker compose down -v

# View logs for all services
docker compose logs -f

# View logs for a specific service
docker compose logs -f backend

# Restart a single service
docker compose restart backend

# Rebuild a single service without cache
docker compose build --no-cache backend

# Run a one-off command in a service
docker compose exec backend bash

# Scale a service (e.g., run 3 worker instances)
docker compose up -d --scale worker=3

# Check service status
docker compose ps

# Pull latest images
docker compose pull
```

---

## 🐍 Django (inside Docker or VPS)

> **Your service names** (from `docker compose ps`):
> - Backend service: `drpython_backend` → container: `agency_api`
> - Frontend service: `drpython_frontend` → container: `agency_frontend`

```bash
# Run Django management commands (via uv)
docker compose exec drpython_backend uv run manage.py <command>
# or by container name:
docker exec agency_api uv run manage.py <command>

# Apply database migrations
docker compose exec drpython_backend uv run manage.py migrate

# Create new migrations
docker compose exec drpython_backend uv run manage.py makemigrations

# Show pending migrations
docker compose exec drpython_backend uv run manage.py showmigrations

# Create superuser
docker compose exec drpython_backend uv run manage.py createsuperuser

# Collect static files
docker compose exec drpython_backend uv run manage.py collectstatic --no-input

# Django system check
docker compose exec drpython_backend uv run manage.py check

# Open Django shell
docker compose exec drpython_backend uv run manage.py shell

# Open Django shell with IPython
docker compose exec drpython_backend uv run manage.py shell -i ipython

# Prune old guest chat sessions (custom command)
docker compose exec drpython_backend uv run manage.py prune_guest_chats --days=30

# Flush the database (⚠️ deletes all data)
docker compose exec drpython_backend uv run manage.py flush

# Load fixture data
docker compose exec drpython_backend uv run manage.py loaddata fixture.json

# Dump data to fixture
docker compose exec drpython_backend uv run manage.py dumpdata > backup.json

# Run one-off command without the service needing to be up
docker compose run --rm drpython_backend uv run manage.py migrate
```

---

## ⚡ Next.js / Node (inside Docker or VPS)

```bash
# Install dependencies
docker compose exec frontend npm install --legacy-peer-deps

# Build production bundle
docker compose exec frontend npm run build

# Start dev server
docker compose exec frontend npm run dev

# Check Next.js build output size
docker compose exec frontend npx next info
```

---

## 🗄️ PostgreSQL (inside Docker)

```bash
# Open psql shell inside the db container
docker compose exec db psql -U <db_user> -d <db_name>

# Dump database to file
docker compose exec db pg_dump -U <db_user> <db_name> > backup_$(date +%Y%m%d).sql

# Restore database from dump
cat backup.sql | docker compose exec -T db psql -U <db_user> -d <db_name>

# List databases
docker compose exec db psql -U <db_user> -c "\l"

# List tables
docker compose exec db psql -U <db_user> -d <db_name> -c "\dt"

# Run a SQL query
docker compose exec db psql -U <db_user> -d <db_name> -c "SELECT COUNT(*) FROM auth_user;"
```

---

## 🔴 Redis (inside Docker)

```bash
# Open Redis CLI
docker compose exec redis redis-cli

# Check Redis info
docker compose exec redis redis-cli INFO

# Flush all Redis keys (⚠️ clears cache & sessions)
docker compose exec redis redis-cli FLUSHALL

# Monitor Redis commands in real time
docker compose exec redis redis-cli MONITOR

# Check memory usage
docker compose exec redis redis-cli INFO memory
```

---

## 🌐 Nginx (inside Docker or VPS)

```bash
# Test Nginx config syntax
docker compose exec nginx nginx -t

# Reload Nginx config without downtime
docker compose exec nginx nginx -s reload

# View Nginx access logs
docker compose exec nginx tail -f /var/log/nginx/access.log

# View Nginx error logs
docker compose exec nginx tail -f /var/log/nginx/error.log
```

---

## 🖥️ VPS — System

```bash
# Check disk usage
df -h

# Check disk usage of a specific directory
du -sh /var/lib/docker/

# Check memory usage
free -h

# Check CPU load & processes
htop

# Check open ports
ss -tulnp

# View system logs
journalctl -f

# View logs for a systemd service
journalctl -u nginx -f

# Restart a systemd service
sudo systemctl restart nginx

# Check service status
sudo systemctl status nginx

# Enable service to start on boot
sudo systemctl enable nginx
```

---

## 🔒 SSL / Certbot (Let's Encrypt)

```bash
# Issue a new SSL certificate
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Renew all certificates
sudo certbot renew

# Dry run renewal (test without making changes)
sudo certbot renew --dry-run

# List all certificates
sudo certbot certificates
```

---

## 🔄 Deployment Workflow

```bash
# 1. Pull latest code
git pull origin main

# 2. Rebuild and restart services
docker compose up -d --build

# 3. Run migrations
docker compose exec backend uv run manage.py migrate

# 4. Collect static files
docker compose exec backend uv run manage.py collectstatic --no-input

# 5. Reload Nginx
docker compose exec nginx nginx -s reload
```

---

## 📦 Docker — Image Management

```bash
# Build image with a tag
docker build -t myapp:latest -f Dockerfile .

# Push image to Docker Hub
docker tag myapp:latest username/myapp:latest
docker push username/myapp:latest

# Pull image from Docker Hub
docker pull username/myapp:latest

# Save image to tar file
docker save myapp:latest | gzip > myapp.tar.gz

# Load image from tar file
docker load < myapp.tar.gz

# Show image build layers & sizes
docker history myapp:latest
```

---

## 📊 Monitoring

```bash
# Live container resource usage (CPU, RAM, Network)
docker stats

# Live stats for a specific container
docker stats <container_name>

# Check container health
docker inspect --format='{{.State.Health.Status}}' <container_name>
```

---

## 🧹 Clean Docker Reset + Seed Data (This Project)

> ⚠️ This wipes **all data** and starts fresh. Use only on dev/staging.

### Step 1 — Tear down everything (containers + volumes)

```bash
# Stop and remove containers AND their volumes (wipes the SQLite/Postgres DB)
docker compose down -v

# Also remove orphan containers
docker compose down -v --remove-orphans
```

### Step 2 — Remove old images (optional, forces full rebuild)

```bash
docker compose build --no-cache
```

### Step 3 — Start fresh

```bash
docker compose up -d
```

### Step 4 — Wait for backend to be ready, then run migrations

```bash
# Check backend logs to confirm it's up
docker compose logs -f drpython_backend

# Run migrations manually if needed (usually auto-runs in CMD)
docker compose exec drpython_backend uv run manage.py migrate
```

### Step 5 — Seed the database

```bash
# Seed CMS data (portfolio, blog posts, tech tags, projects, clients)
docker compose exec drpython_backend uv run manage.py seed

# Seed services data
docker compose exec drpython_backend uv run manage.py seed_services

# Create a superuser manually
docker compose exec drpython_backend uv run manage.py createsuperuser
```

### Step 6 — Confirm everything is healthy

```bash
# List running containers
docker compose ps

# Django health check
docker compose exec drpython_backend uv run manage.py check

# Show applied migrations
docker compose exec drpython_backend uv run manage.py showmigrations
```

---

### 🔁 One-liner Full Reset (copy-paste)

```bash
docker compose down -v --remove-orphans && \
docker compose up -d && \
sleep 5 && \
docker compose exec drpython_backend uv run manage.py migrate && \
docker compose exec drpython_backend uv run manage.py seed && \
docker compose exec drpython_backend uv run manage.py seed_services && \
echo "✅ Fresh environment ready!"
```

> **Tip:** If you don't want to lose your admin user, run `createsuperuser` after seeding — the `seed` command uses `get_or_create` so it won't duplicate existing users.
