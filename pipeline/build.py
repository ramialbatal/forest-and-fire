"""Step 2: rebuild every file in data/ from the downloaded inputs.

    python pipeline/build.py

Takes about 10 minutes and 8 GB of memory, because it reads all 12.6 million fires at once.
The numbers it prints are the ones quoted on the website.
"""

import frequent
import website_basemap
import website_fires
import website_replant


def main():
    website_fires.write()
    frequent.check()
    website_replant.write()
    website_basemap.write()


if __name__ == "__main__":
    main()
