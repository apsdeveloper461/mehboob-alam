    # Step 4 — Collect partial results from workers
    print(f"\n  {B_WHITE}Collecting results ...{RESET}")
    C = np.zeros((N, N), dtype=np.float64)
    recv_times = []
    for rank in range(1, num_workers + 1):
        start, n_rows = partition[rank - 1]
        partial = np.zeros((n_rows, N), dtype=np.float64)
        t = time.perf_counter()
        comm.Recv(partial, source=rank, tag=TAG_RES)
        recv_times.append(time.perf_counter() - t)
        C[start:start+n_rows, :] = partial
        progress_bar_n("Receiving ", num_workers, rank, color=B_GREEN)
    print()

    distributed_time = time.perf_counter() - start_time

    # Step 5 — Animate assembly
    print(f"\n  {CYAN}Assembling final result matrix ...{RESET}")
    progress_bar("Assembling C", steps=30, color=MAGENTA, delay=0.04)

    # Step 6 — Verify
    sp2 = Spinner("Verifying result against NumPy reference ...", YELLOW)
    sp2.start()
    ok = np.allclose(C, A @ B, atol=1e-6)
    sp2.stop(ok)
    print(f"  Correctness : {'PASSED [OK]' if ok else 'FAILED [!!]'}\n")

    # Step 7 — Summary
