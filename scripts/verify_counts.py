import pandas as pd

awards_path = "data/raw/worldbank/contract_awards_in_investment_project_financing_since_fy_2020.csv"
df = pd.read_csv(awards_path, low_memory=False)

# Query 1: Assam WB contracts signed after 2021
assam_awards = df[
    df["Project Name"].fillna("").str.contains("Assam", case=False)
    | df["Contract Description"].fillna("").str.contains("Assam", case=False)
].copy()
assam_awards["signing_date"] = pd.to_datetime(assam_awards["Contract Signing Date"], errors="coerce")
assam_awards["signing_year"] = assam_awards["signing_date"].dt.year

total_assam = len(assam_awards)
valid_dated_assam = assam_awards["signing_year"].dropna()
post_2021_assam = int((assam_awards["signing_year"] > 2021).sum())
gte_2021_assam = int((assam_awards["signing_year"] >= 2021).sum())

print("--- ASSAM WB CONTRACTS ---")
print(f"Total Assam awards found: {total_assam}")
print("By year distribution:")
print(assam_awards["signing_year"].value_counts(dropna=False).sort_index())
pct_post_2021 = (post_2021_assam / len(valid_dated_assam)) * 100
print(f"Signed > 2021 (2022 to 2026): {post_2021_assam} of {len(valid_dated_assam)} = {pct_post_2021:.2f}%")
print(
    f"Signed >= 2021: {gte_2021_assam} of {len(valid_dated_assam)} = {(gte_2021_assam / len(valid_dated_assam)) * 100:.2f}%"
)

# Query 2: Contracts under 10 lakhs (INR 1,000,000)
# Check tenders in tenders.csv
tenders_df = pd.read_csv("data/processed/tenders.csv", low_memory=False)
under_10l_tenders = int((tenders_df["estimated_value"] < 1000000).sum())
under_10l_positive = int(((tenders_df["estimated_value"] < 1000000) & (tenders_df["estimated_value"] > 0)).sum())
print("\n--- TENDERS UNDER 10 LAKHS ---")
print(f"Total tenders: {len(tenders_df)}")
print(f"Tenders with estimated_value < 1,000,000 INR: {under_10l_tenders}")
print(f"Tenders with estimated_value between 0 and 1,000,000 INR: {under_10l_positive}")

# Check proc method / RFQs in tenders
rfq_count = int(
    tenders_df["procurement_method"].fillna("").str.contains("RFQ|request for quotation|quotation", case=False).sum()
)
print(f"RFQ / Quotation tenders: {rfq_count}")

# Check World Bank awards under $12,000 USD (~10 Lakhs INR)
wb_under_10l = int((assam_awards["Supplier Contract Amount (USD)"] < 12000).sum())
print(f"Assam WB awards under $12,000 USD (~10 Lakhs INR): {wb_under_10l}")
