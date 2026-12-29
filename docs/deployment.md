# Deployment Guide

SCIENTRY runs in three containers: the database (MongoDB), the server (Flask, `server/`) and the website (Next.js, `front/scientry/`). Two compose files describe them:

- [docker-compose-DEV.yml](https://github.com/guigolab/scientry/blob/master/docker-compose-DEV.yml) builds everything from your copy of the code.
- [docker-compose.yml](https://github.com/guigolab/scientry/blob/master/docker-compose.yml) is the production server of the CRG: ready-made images behind Traefik.

You need Git and Docker with Docker Compose (on older servers the command is `docker-compose` instead of `docker compose`). Production also needs a domain name and an SSL certificate.

## Settings (.env)

Both files read their settings from a file named `.env` next to them. This one is for your own computer:

```bash
# Database. DB_USER and DB_PASS are also the first administrator of the website
DB_NAME=scientry
DB_USER=scientry_admin
DB_PASS=dev-password
DB_HOST=LIMS_DB
DB_PORT=27017
MONGO_INITDB_ROOT_USERNAME=root
MONGO_INITDB_ROOT_PASSWORD=dev-root-password
MONGO_INITDB_DATABASE=admin

# Server
API_HOST=lims_server
API_PORT=80
PROCESSES=1
THREADS=4
FLASK_ENV=development
JWT_SECRET_KEY=dev-secret-key
FILES_FOLDER=files

# Website
BASE_PATH=
```

These values are different in production:

| Setting | Production | Why |
|---|---|---|
| `FLASK_ENV` | `production` | The login cookie is then only sent over https. |
| `PROCESSES`, `THREADS` | `4`, `16` | The server handles 4 × 16 requests at the same time. A long upload or import keeps one of them busy. |
| `DB_PASS`, `MONGO_INITDB_ROOT_PASSWORD`, `JWT_SECRET_KEY` | long random texts, for example from `openssl rand -hex 32` | Whoever knows the secret key can log in as anybody. Changing it logs everybody out. |
| `BASE_PATH` | `/lims` | The address of the website. It is built into the website image, so it must be the same as in `.gitlab-ci.yml`. |

These are optional:

| Setting | Default | Meaning |
|---|---|---|
| `JWT_HOURS` | 24 | Hours until a user has to log in again |
| `MAX_UPLOAD_MB` | 1024 | Largest upload |
| `TSV_MAX_MB` | 100 | Largest TSV import |

On the CRG server GitLab writes the `.env` file from its variable `ENV_FILE` at every deployment, so change the settings there.

If there is no admin, the server creates one at start from `DB_USER` and `DB_PASS`; a failure is in the server log.

MongoDB creates its accounts only once, when its data folder is still empty. Changing a database password in `.env` later does not change it in the database.

## Development

```bash
git clone https://github.com/guigolab/scientry.git
cd scientry
# write the .env file from above, then:
docker compose -f docker-compose-DEV.yml up -d --build
```

- Website: `http://localhost:3000`. Log in with `DB_USER` and `DB_PASS`.
- API: `http://localhost:5010/api`. The server restarts by itself when a file in `server/` changes.
- Database: port 27013, only from this computer.
- After a change in `front/scientry/` run the last command again. While you work on the website, `npm run dev` in that folder is faster: it uses the same API.

`docker compose -f docker-compose-DEV.yml logs -f` shows the logs. `down` stops everything and keeps the data; `down -v` also deletes the database.

### Development data from before December 2026

The older `docker-compose-DEV.yml` kept the database in a volume without a name, and `down` followed by `up` started with an empty one. Copy the data once into the named volume, while the old container still exists and before the first `up` with the new file:

```bash
docker stop LIMS_DB
docker run --rm --volumes-from LIMS_DB mongo bash -c 'cp -a /data/db/. /var/lib/mongodb-data/'
```

## Production

`docker-compose.yml` expects:

- Traefik on the Docker network `monstre`, with an https entry point named `web_https`. Change these names and `genome.crg.es` to yours.
- The folders `/data/lims-data` (database) and `/data/lims-files` (uploaded files).
- The two images. GitLab builds them on every push to `master` and then restarts the containers. Without access to that registry, build them under the same names:

```bash
docker build -t gitlab.hpc.crg.es:5005/monstre/lims/lims_server ./server
docker build --build-arg BASE_PATH=/lims --build-arg API_PROXY_TARGET=http://lims_server:5000 -t gitlab.hpc.crg.es:5005/monstre/lims/lims_client ./front/scientry
docker compose up -d
```

### Traefik

The labels in `docker-compose.yml` send `/lims/api` straight to the server and the rest of `/lims` to the website. They allow 30 logins a minute from one address. If another proxy stands in front of Traefik, all users share one address: see `ipStrategy` in the Traefik guide.

Two things belong to the configuration of Traefik itself:

- Traefik 3 cuts off a request when its upload takes longer than 60 seconds. Start it with `--entrypoints.web_https.transport.respondingTimeouts.readTimeout=3600s`.
- Versions 3.6.4 to 3.6.6 refuse addresses with an encoded slash, which records with a `/` in their id need. Use 3.6.7 or later.

### Nginx instead of Traefik

`docker-compose.yml` publishes no ports. For nginx on the same machine add `ports: ["127.0.0.1:5000:5000"]` to `lims_server` and `ports: ["127.0.0.1:3000:3000"]` to `lims_client`.

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate /path/to/your/certificate.crt;
    ssl_certificate_key /path/to/your/private.key;

    # nginx refuses uploads over 1 MB and waits 60 seconds unless told otherwise
    client_max_body_size 1g;
    proxy_read_timeout 3600s;
    proxy_request_buffering off;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Website
    location /lims {
        proxy_pass http://127.0.0.1:3000;
    }

    # API: the server does not know the /lims in front
    location /lims/api/ {
        proxy_pass http://127.0.0.1:5000/api/;
    }
}
```

The login limit is a Traefik rule. With nginx, use `limit_req` for `POST /lims/api/auth/login`.

For the certificate, use Let's Encrypt:

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

### Backup

The database port is not published, so the backup runs inside the container. Keep the file outside the folder that GitLab uses, a deployment removes unknown files there:

```bash
docker exec LIMS_DB sh -c 'mongodump --archive --gzip --db "$DB_NAME" -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' > ~/lims-$(date +%F).archive.gz
```

Copy the folder `/data/lims-files` too. This puts a backup back and replaces what is in the database now:

```bash
docker exec -i LIMS_DB sh -c 'mongorestore --archive --gzip --drop -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' < ~/lims-2026-12-28.archive.gz
```

### First start of a version from December 2026 or later

1. **Make a backup before the update, and keep the old version** ([how](#go-back-to-the-version-from-before-december-2026)). The new server stores passwords as hashes, at the latest when a user logs in. That cannot be undone, and an older version cannot check them.
2. Start the new version.
3. Bring the stored data up to date. Without `--apply` each command only shows what it would do:

```bash
docker exec lims_server python tools/migrate_db.py indexes
docker exec lims_server python tools/migrate_db.py values
docker exec lims_server python tools/migrate_db.py passwords
```

- `indexes` creates the indexes that keep long lists fast, and removes the ones they replace. If the server needs a new index before that, it builds it itself and that one request waits.
- `values` stores numbers, dates and lists from old imports the way new ones are stored. The old values are first written to a file in `/data/lims-files`.
- `passwords` hashes the passwords of users who have not logged in yet. Everybody keeps their password.

4. Look for models that the new version no longer accepts. This command changes nothing:

```bash
docker exec lims_server python tools/check_models.py
```

The models it lists keep working, with three exceptions:

- An attribute whose name starts with `_` takes no new values, and one whose name has a comma is empty in an export. Give them a new name on the website ([Override Edit Mode](./user-guide/models.md#override-edit-mode)). Their values move to the new name.
- If the identifier uses an attribute with several values, a TSV import adds a second copy of a record instead of updating it. Change such records on the website, not with a file.

### Go back to an earlier version

Since December 2026 every image is also stored under the first 8 characters of its commit id (`git log --abbrev=8 --oneline` shows them). Give the images of that commit the name that `docker-compose.yml` uses, and start them:

```bash
VERSION=1a2b3c4d
for image in lims_server lims_client; do
  docker pull gitlab.hpc.crg.es:5005/monstre/lims/$image:$VERSION
  docker tag gitlab.hpc.crg.es:5005/monstre/lims/$image:$VERSION gitlab.hpc.crg.es:5005/monstre/lims/$image
done
docker compose up -d
```

The next push to `master` deploys the newest version again. Old images fill the disk over time: `docker image prune -a --filter "until=720h"` deletes all images on that machine that are older than 30 days and not in use, also the ones named `before` (see below).

### Go back to the version from before December 2026

Its images have no such name, and they only work with their own `docker-compose.yml`. **Keep both before the first push to `master`.** On the production server, this command shows the folder that GitLab starts the containers from:

```bash
docker inspect lims_server --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
```

Go to that folder and keep a copy of it, and give the two images a second name:

```bash
mkdir -m 700 ~/lims-before
cp -r . ~/lims-before
for image in lims_server lims_client; do
  docker tag gitlab.hpc.crg.es:5005/monstre/lims/$image gitlab.hpc.crg.es:5005/monstre/lims/$image:before
done
```

To go back, run `docker compose down` in the folder of the new version. Then start the old one. It cannot check the new passwords, so it needs the [backup](#backup) from before the update; what people entered since then is lost:

```bash
cd ~/lims-before
for image in lims_server lims_client; do
  docker tag gitlab.hpc.crg.es:5005/monstre/lims/$image:before gitlab.hpc.crg.es:5005/monstre/lims/$image
done
docker compose up -d lims_db
docker exec -i LIMS_DB sh -c 'mongorestore --archive --gzip --drop -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' < ~/lims-2026-12-28.archive.gz
docker compose up -d
```

## Documentation (GitHub Pages)

Every push to `master` that changes `docs/` publishes this documentation (`.github/workflows/docs.yml`). To see it on your computer:

```bash
cd docs
npm ci
npm run docs:dev
```

`npm run docs:build` also reports links that lead nowhere.

## Getting Help

1. **Check the logs**: `docker compose logs`, or `docker compose -f docker-compose-DEV.yml logs`
2. **Check the settings**: compare your `.env` with the tables above
3. **Contact support**: emilio.righi@crg.eu
