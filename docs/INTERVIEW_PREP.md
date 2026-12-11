# Interview preparation

1. **Why chronological validation?** Random splitting exposes later conditions to training and gives unrealistic future-performance estimates.
2. **How is the model selected?** Lowest mean MAE over three seven-day windows contained in the training period; final holdout errors do not select it.
3. **Why include a naive baseline?** A weekly repeat is a strong, transparent reference for seasonal retail data. Complexity must improve measured performance.
4. **What does ARIMA model?** Autoregression, differencing and moving-average errors, here fixed order (1,1,1). No claim of optimal order or automatic model discovery.
5. **Why calendar Ridge?** Trend and weekday signals give an interpretable regularized regression without future revenue features.
6. **Why sMAPE as well as MAE/RMSE?** It is scale-relative; zeros require explicit denominator handling. MAE/RMSE remain in revenue units and expose magnitude.
7. **What do confidence intervals mean?** Conditional model uncertainty, not a guaranteed business range. Only the fitted ARIMA provides model-based intervals here.
8. **Why reject gaps?** Missing records do not prove zero revenue. Filling must be an explicit, reported assumption.
9. **What is the deployment limit?** Local single user, bounded daily history, no authentication or production monitoring. Further operational use requires reviewed security and domain validation.
10. **What would you improve?** Real rolling-origin datasets, promotion/holiday covariates, broader horizons and calibration monitoring, evaluated independently rather than claiming synthetic success generalizes.
