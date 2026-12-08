# Linux deployment

The [Ubuntu runbook](../linux/README.md) describes provisioning, release activation, TLS, monitoring, rollback and encrypted MongoDB recovery. All production configuration and operational scripts are under [linux/](../linux/).

The public hostname serves both the React app and the Express API behind Nginx. Flutter uses its HTTPS API URL. PM2 runs one HTTP process and one BullMQ worker under the `careerforge` account. MongoDB and Redis stay private. Release-specific worker heartbeats keep the readiness endpoint from accepting a release before its own worker is available.

For a deployment review, record the commit ID, passing CI run, public readiness result, certificate renewal test, reboot test, and scratch restore result. Confirm that web sign-in and chat streaming work through the real HTTPS origin. Finish platform builds and live provider verification separately using the [Flutter guide](MOBILE_SETUP.md).
