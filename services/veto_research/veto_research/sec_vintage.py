"""Select eligible annual SEC vintages without silently changing periods."""


def select_annual_vintages(candidates):
    selected = {}
    accession_metadata = {}
    for year, rows in candidates.items():
        periods = {(row['start'], row['end']) for row in rows}
        if len(periods) != 1:
            raise ValueError('conflicting SEC annual periods within end year')
        # One accession may report several annual periods, but its filing
        # date and form must remain consistent across the entire concept.
        for row in rows:
            identity = row['accn']
            metadata = (row['filed'], row['form'])
            if identity in accession_metadata and accession_metadata[identity] != metadata:
                raise ValueError('conflicting SEC accession metadata')
            accession_metadata[identity] = metadata
        latest = max(row['filed'] for row in rows)
        same_date = [row for row in rows if row['filed'] == latest]
        unique = {(row['start'], row['end'], row['val'], row['accn'], row['form'])
                  for row in same_date}
        if len(unique) != 1:
            raise ValueError('conflicting SEC vintage on one filing date')
        selected[year] = same_date[0]
    return selected
