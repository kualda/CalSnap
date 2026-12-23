package app.calsnap.auth;

import java.util.concurrent.*;

/** Serialize vault operations, releasing the worker after a short idle period. */
final class AuthWorker {
    static ThreadPoolExecutor create() {
        return new ThreadPoolExecutor(0,1,1,TimeUnit.SECONDS,new LinkedBlockingQueue<Runnable>(),
            r -> new Thread(r,"CalSnap-Auth"));
    }
}
