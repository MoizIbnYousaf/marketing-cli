// Linux only. A Studio launched by an outside test may outlive the test's
// own CLI process. Adopt only descendants of this run, including detached
// children, and close them before removing the disposable checkout.
#define _GNU_SOURCE
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <sys/prctl.h>
#include <sys/wait.h>
#include <unistd.h>

static int finish_children(void) {
    char path[96];
    snprintf(path, sizeof path, "/proc/self/task/%ld/children", (long)getpid());
    for (int tick = 0; tick < 100; ++tick) {
        pid_t child;
        do { child = waitpid(-1, NULL, WNOHANG); } while (child > 0 || (child == -1 && errno == EINTR));
        if (child < 0) return errno == ECHILD ? 0 : -1;
        // This process has one thread and never reaps while walking the list.
        // An exited child keeps its pid until the next waitpid.
        FILE *list = fopen(path, "r");
        if (!list) return -1;
        long id;
        while (fscanf(list, "%ld", &id) == 1) {
            if (id > 1 && kill((pid_t)id, tick < 60 ? SIGTERM : SIGKILL) < 0 && errno != ESRCH) {
                fclose(list);
                return -1;
            }
        }
        fclose(list);
        usleep(50000);
    }
    return -1;
}

int main(int argc, char **argv) {
    if (argc < 2 || prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0) != 0) return 125;
    sigset_t signals, saved;
    sigemptyset(&signals);
    sigaddset(&signals, SIGCHLD);
    sigaddset(&signals, SIGHUP);
    sigaddset(&signals, SIGINT);
    sigaddset(&signals, SIGTERM);
    if (sigprocmask(SIG_BLOCK, &signals, &saved)) return 125;
    pid_t judge = fork();
    if (judge < 0) return 125;
    if (judge == 0) {
        if (sigprocmask(SIG_SETMASK, &saved, NULL)) _exit(125);
        execvp(argv[1], argv + 1);
        _exit(127);
    }
    int status = 0, stopped = 0;
    pid_t pid = 0;
    // Reap short-lived browser helpers while the tests are still running.
    while (!stopped && pid != judge) {
        pid = waitpid(-1, &status, WNOHANG);
        if (pid < 0 && errno != EINTR) break;
        if (!pid) {
            int sig;
            if (sigwait(&signals, &sig)) break;
            if (sig != SIGCHLD) stopped = sig;
        }
    }
    if (finish_children()) {
        fputs("Could not finish the isolated judge's child processes.\n", stderr);
        return 125;
    }
    if (stopped) return 128 + stopped;
    if (pid != judge) return 125;
    return WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
}
