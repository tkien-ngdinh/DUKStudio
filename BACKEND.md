# GradStudio backend

## Sandbox checkout

For both the 30% deposit and the 70% balance, the three payment choices (`bank_transfer`, `vnpay`, and `momo`) open the same VNPay sandbox checkout in PA4.

## Not done

The customer gallery cannot disable the 70% checkout button specifically for an unfinished photographer job. The customer booking response does not expose that status. Express checks the job on `POST /api/payments/remaining` and the gallery displays the reason when the server returns HTTP 409. For PA5, add a reviewed boolean `jobCompleted` to the customer booking contract so the gallery can explain the outstanding job and disable checkout before submission. Keep the server check authoritative.
