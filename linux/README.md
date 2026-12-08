# CareerForge on Ubuntu

Nginx serves the Vite build and proxies the single Express API on loopback port 5000. PM2 runs an API process and a BullMQ worker from the same release. MongoDB and Redis stay private. The Flutter build uses the public HTTPS origin for the same API.

## Provision a host

Use Ubuntu 24.04 with a DNS hostname pointing at the host and inbound ports 80 and 443 available. Provision a private MongoDB server or Atlas project, and install MongoDB Database Tools if using the backup scripts. The bootstrap installs Node.js 24, Nginx, Redis, PM2, Certbot, and runtime tools.

```bash
sudo bash linux/scripts/bootstrap.sh
```

Edit `/var/www/careerforge-ai/shared/.env` and set `FRONTEND_URL`, `MONGODB_URI`, and `REDIS_URL`. The bootstrap generates independent JWT signing secrets and preserves an existing environment file. Keep the production origin aligned with the hostname and configure optional mail, Google, and AI credentials there. Use a Redis instance or database reserved for this deployment. For local Redis, keep loopback binding and protected mode, and enable AOF persistence with `maxmemory-policy noeviction`.

Provide the `careerforge` account with a clone and read access to the repository. Use a read-only deploy key for a private repository. Keep the clone under `/var/www/careerforge-ai/repository` or pass `CAREERFORGE_REPOSITORY` when running the deployment script.

## Deploy and configure TLS

Run the deploy script as the application user, from the source clone, with a tested Git revision. The script builds from that commit, checks the production environment, saves Vite chunks for active browser tabs, and activates an immutable release directory. If activation or the readiness check fails, it switches back to the previous release.

```bash
cd /var/www/careerforge-ai/repository
bash linux/scripts/deploy.sh deploy "$(git rev-parse HEAD)"
bash linux/scripts/healthcheck.sh
```

As root on the host, configure the Nginx site. Substitute the registered hostname and ACME contact.

```bash
sudo bash linux/scripts/configure-nginx.sh your-domain.example admin@your-domain.example
bash linux/scripts/healthcheck.sh https://your-domain.example
sudo certbot renew --dry-run
```

The configurator validates Nginx before reloading. Certbot renewals run the supplied Nginx reload hook. Nginx logs omit the query string from access entries, leaves API errors at their original status, and disables buffering on streamed API endpoints. Ubuntu's Nginx logrotate rule handles the Nginx logs. The CareerForge logrotate rule handles the separate PM2 logs.

After the first successful release, start the saved PM2 processes through systemd. The initial transition restarts both processes.

```bash
sudo -u careerforge env PM2_HOME=/var/www/careerforge-ai/shared/pm2 /usr/local/bin/pm2 kill
sudo systemctl enable --now careerforge-pm2
```

If Atlas Vector Search is enabled, install its index before deploying the new configuration. See the [Knowledge Lab guide](../docs/KNOWLEDGE.md). Keep schema and index changes compatible with the preceding release during rollout.

## Monitor and roll back

```bash
sudo systemctl status careerforge-pm2
sudo -u careerforge env PM2_HOME=/var/www/careerforge-ai/shared/pm2 /usr/local/bin/pm2 status
bash linux/scripts/deploy.sh rollback <known-good-revision>
```

Monitor `/api/v1/health/live` for HTTP process liveness and `/api/v1/health/ready` for MongoDB and the matching release's Redis worker signal. Review the PM2 restart counts and the log files in `shared/logs/`. Inspect database and Redis capacity and track sustained 5xx responses. Rollback restores application code and web assets. It cannot reverse incompatible data migrations or external deliveries.

## Backup and recovery

Store a Database Tools YAML file with the MongoDB connection string in the owner's private directory. Use a database-scoped backup account and point restore rehearsal at a scratch MongoDB server with its own credentials. The age recipient file contains public recipients. Store the corresponding private identity separately from the deployment host.

```bash
bash linux/scripts/backup.sh careerforge /secure/dump.yml /secure/recipients.txt
bash linux/scripts/restore-rehearsal.sh /path/to/careerforge.archive.gz.age careerforge /secure/scratch.yml /secure/age-identity.txt
```

Backups stream directly into age-encrypted files in `backups/`. The rehearsal authenticates the archive before writing and restores into a new namespace without dropping collections. Verify representative records and indexes in that namespace. Move encrypted archives to independent storage and apply an explicit retention policy. Use the point-in-time backup facilities of your MongoDB provider for a consistent production recovery point under ongoing writes.

To schedule encrypted dumps, install the supplied backup service and timer. Set `BACKUP_DB`, `BACKUP_MONGO_CONFIG`, and `BACKUP_RECIPIENT_FILE` in `shared/backup.env`, run the service once, then enable the timer. A production data cutover needs a separately approved recovery window and a decision on revoking restored sessions.

## Verification

The [Linux workflow](../.github/workflows/linux.yml) builds the app and checks split BullMQ processing, Nginx, PM2, and encrypted backup recovery against disposable services. The Windows verification uses an official Nginx binary on loopback. It exercises HTTPS, redirect, SPA fallback, asset and dotfile handling, forwarded-header replacement, streamed responses, and a bounded batch of frontend reads. Production issuance, reboot, origin acceptance, and recovery against operator infrastructure remain release gates.

[Nginx proxy reference](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) · [PM2 start and shutdown](https://pm2.keymetrics.io/docs/usage/signals-clean-restart/) · [MongoDB restore reference](https://www.mongodb.com/docs/database-tools/mongorestore/)
