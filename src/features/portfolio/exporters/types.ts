/** Where a portfolio was loaded from, so exported files can point back at the verifiable source. */
export interface ExportProvenance {
  /** IPFS CID of the portfolio document the content was loaded from. */
  cid: string
  /** Public page URL for the folder, which re-runs the on-chain verification. */
  verificationUrl: string
}
